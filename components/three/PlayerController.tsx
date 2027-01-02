"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import type { KinematicCharacterController } from "@dimforge/rapier3d-compat";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ASSET_PATHS, getCharacter } from "@/data/assets";
import { JUMP_PADS } from "@/data/jumpPads";
import {
  WILD_ZONE,
  WORLD,
  characterSkins,
  interactions,
  isInsideWorld,
  spawnPosition,
  zones,
} from "@/data/world";
import {
  cameraRuntime,
  inputRuntime,
  playerRuntime,
  type AnimationState,
} from "@/lib/runtime";
import { clamp, dampAngle, dampFactor, degToRad } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

/* ------------------------------------------------------------------ */
/*  Third-person character controller                                  */
/*                                                                     */
/*  • Character comes from the registry (data/assets.ts): each playable */
/*    model has its own height, capsule radius, speed and animation     */
/*    source (external protagonist clips or embedded blocky/mini clips).*/
/*  • Physics: kinematic capsule driven by Rapier's character           */
/*    controller against the building trimesh + house colliders.        */
/*  • Jump pads apply a real upward + forward velocity impulse.         */
/* ------------------------------------------------------------------ */

const MOVE = WORLD.movement;
const ANIM_URLS = [
  ASSET_PATHS.protagonistAnimations.idle,
  ASSET_PATHS.protagonistAnimations.walk,
  ASSET_PATHS.protagonistAnimations.run,
  ASSET_PATHS.protagonistAnimations.jump,
] as const;

const MOVE_KEYS = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
]);

const CROUCH_KEYS = new Set(["ControlLeft", "ControlRight"]);

interface ControllerMemory {
  vx: number;
  vz: number;
  vy: number;
  speed: number;
  crouch: number;
  grounded: boolean;
  coyote: number;
  jumpBuffer: number;
  jumpCooldown: number;
  padCooldown: number;
  facing: number;
  targetFacing: number;
  anim: AnimationState;
  zoneId: string;
  proxTimer: number;
  respawnPending: boolean;
  lastTime: number;
}

function createMemory(): ControllerMemory {
  return {
    vx: 0,
    vz: 0,
    vy: 0,
    speed: 0,
    crouch: 0,
    grounded: false,
    coyote: 0,
    jumpBuffer: 0,
    jumpCooldown: 0,
    padCooldown: 0,
    facing: WORLD.spawn.cameraYaw + Math.PI,
    targetFacing: WORLD.spawn.cameraYaw + Math.PI,
    anim: "idle",
    zoneId: "",
    proxTimer: 0,
    respawnPending: false,
    lastTime: 0,
  };
}

function findEmbeddedClip(
  animations: THREE.AnimationClip[],
  name: string | undefined,
): THREE.AnimationClip | null {
  if (!name || animations.length === 0) return null;
  const lower = name.toLowerCase();
  const exact = animations.find((clip) => clip.name.toLowerCase() === lower);
  if (exact) return exact;
  const partial = animations.find((clip) => clip.name.toLowerCase().includes(lower));
  return partial ?? null;
}

function pickLongest(gltf: GLTF | undefined): THREE.AnimationClip {
  if (!gltf || gltf.animations.length === 0) {
    throw new Error("Animation clip is missing from its GLB file.");
  }
  return gltf.animations.reduce((longest, clip) =>
    clip.duration > longest.duration ? clip : longest,
  );
}

export function PlayerController() {
  /* ----------------------------- assets ---------------------------- */
  const characterId = usePortalStore((state) => state.characterId);
  const characterSkinId = usePortalStore((state) => state.characterSkin);
  const def = getCharacter(characterId);
  const skinOption =
    characterSkins.find((option) => option.id === characterSkinId) ?? characterSkins[0];

  const characterGltf = useGLTF(def.modelUrl);
  const skinTexture = useTexture(skinOption.url);
  const animationGltfs = useLoader(GLTFLoader, ANIM_URLS as unknown as string[]) as GLTF[];

  /* --------------------------- visual model ------------------------ */
  const { visual, clonedMaterials } = useMemo(() => {
    const root = cloneSkeleton(characterGltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    const scale = def.height / rawHeight;

    if (def.usesSkins) {
      skinTexture.colorSpace = THREE.SRGBColorSpace;
      skinTexture.anisotropy = 4;
      skinTexture.needsUpdate = true;
    }

    const materials: THREE.Material[] = [];
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;

      const source = (
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      ) as THREE.MeshStandardMaterial;
      const material = source.clone();
      if (def.usesSkins) {
        material.map = skinTexture;
        material.color.set("#ffffff");
      }
      if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
      material.roughness = 0.68;
      material.metalness = 0.04;
      material.needsUpdate = true;
      mesh.material = material;
      materials.push(material);
    });

    const wrapper = new THREE.Group();
    wrapper.name = "character-visual";
    wrapper.rotation.order = "YXZ";
    wrapper.add(root);
    root.scale.setScalar(scale);
    // Feet rest exactly on the capsule bottom (ground alignment).
    root.position.y = -bounds.min.y * scale + def.groundOffset;

    return { visual: wrapper, clonedMaterials: materials };
  }, [characterGltf, skinTexture, def]);

  useEffect(
    () => () => {
      clonedMaterials.forEach((material) => material.dispose());
    },
    [clonedMaterials],
  );

  /* --------------------------- animations -------------------------- */
  const clips = useMemo(() => {
    if (def.animationMode === "external") {
      return {
        idle: pickLongest(animationGltfs[0]),
        walk: pickLongest(animationGltfs[1]),
        run: pickLongest(animationGltfs[2]),
        jump: pickLongest(animationGltfs[3]),
      } as Record<AnimationState, THREE.AnimationClip | null>;
    }
    const names = def.embeddedAnimations ?? { idle: "idle", walk: "walk", run: "sprint" };
    return {
      idle: findEmbeddedClip(characterGltf.animations, names.idle),
      walk: findEmbeddedClip(characterGltf.animations, names.walk),
      run: findEmbeddedClip(characterGltf.animations, names.run),
      jump: findEmbeddedClip(characterGltf.animations, names.jump),
    } as Record<AnimationState, THREE.AnimationClip | null>;
  }, [animationGltfs, characterGltf, def]);

  const { mixer, actions } = useMemo(() => {
    const newMixer = new THREE.AnimationMixer(visual);
    const make = (clip: THREE.AnimationClip | null, loop: boolean) => {
      if (!clip) return null;
      const action = newMixer.clipAction(clip);
      if (loop) action.setLoop(THREE.LoopRepeat, Infinity);
      else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      return action;
    };
    const map: Record<AnimationState, THREE.AnimationAction | null> = {
      idle: make(clips.idle, true),
      walk: make(clips.walk, true),
      run: make(clips.run, true),
      jump: make(clips.jump, false),
    };
    map.idle?.play();
    if (!map.idle) map.walk?.play();
    return { mixer: newMixer, actions: map };
  }, [visual, clips]);

  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const mixerRef = useRef(mixer);
  mixerRef.current = mixer;


  /* ----------------------------- physics --------------------------- */
  const { rapier } = useRapier();
  const bodyRef = useRef<RapierRigidBody>(null);
  const colliderRef = useRef<RapierCollider>(null);
  const visualRef = useRef<THREE.Group>(null);
  const controllerRef = useRef<KinematicCharacterController | null>(null);
  const memoryRef = useRef<ControllerMemory>(createMemory());

  // Character-specific capsule (rebuilt whenever the selected model changes).
  const capsuleRadius = def.capsuleRadius;
  const capsuleHalfHeight = Math.max(0.12, def.height / 2 - capsuleRadius);
  const capsuleCenterY = capsuleHalfHeight + capsuleRadius;

  const applyAnim = useCallback(
    (requested: AnimationState) => {
      const s = memoryRef.current;
      // Fall back to idle when a model has no jump clip (blocky kit).
      const next: AnimationState = actions[requested] ? requested : "idle";
      if (s.anim === next) return;
      const previous = actions[s.anim];
      const action = actions[next];
      const fade = next === "jump" ? 0.08 : s.anim === "jump" ? 0.18 : 0.2;
      action?.reset();
      if (action) {
        action.enabled = true;
        action.setEffectiveWeight(1);
        action.setEffectiveTimeScale(1);
        action.fadeIn(fade).play();
      }
      previous?.fadeOut(fade);
      s.anim = next;
      playerRuntime.anim = next;
    },
    [actions],
  );

  useBeforePhysicsStep((world) => {
    const body = bodyRef.current;
    const collider = colliderRef.current;
    if (!body || !collider) return;

    if (!controllerRef.current) {
      const controller = world.createCharacterController(MOVE.controllerOffset);
      controller.setUp({ x: 0, y: 1, z: 0 });
      controller.enableAutostep(MOVE.autostepMaxHeight, MOVE.autostepMinWidth, true);
      controller.enableSnapToGround(MOVE.snapToGround);
      controller.setMaxSlopeClimbAngle(degToRad(MOVE.maxSlopeClimbDeg));
      controller.setMinSlopeSlideAngle(degToRad(MOVE.minSlopeSlideDeg));
      controller.setApplyImpulsesToDynamicBodies(false);
      controller.setCharacterMass(70);
      controllerRef.current = controller;
    }
    const controller = controllerRef.current;

    const s = memoryRef.current;
    const now = performance.now();
    const dt = s.lastTime === 0 ? 1 / 60 : clamp((now - s.lastTime) / 1000, 0.001, 0.05);
    s.lastTime = now;

    const store = usePortalStore.getState();
    const canControl =
      store.phase === "playing" &&
      store.activePanel === null &&
      store.activeNpcId === null &&
      !store.isPaused &&
      !store.isQuickNavOpen;

    /* ---------------- gather input ---------------- */
    let forwardInput = 0;
    let rightInput = 0;
    if (canControl) {
      const keys = inputRuntime.keys;
      if (keys.has("KeyW") || keys.has("ArrowUp")) forwardInput += 1;
      if (keys.has("KeyS") || keys.has("ArrowDown")) forwardInput -= 1;
      if (keys.has("KeyD") || keys.has("ArrowRight")) rightInput += 1;
      if (keys.has("KeyA") || keys.has("ArrowLeft")) rightInput -= 1;
      forwardInput += inputRuntime.moveY;
      rightInput += inputRuntime.moveX;
    }
    const rawMagnitude = Math.hypot(forwardInput, rightInput);
    const wishMagnitude = Math.min(1, rawMagnitude);
    const hasInput = rawMagnitude > 0.05;
    const normalizer = rawMagnitude > 1 ? 1 / rawMagnitude : 1;
    forwardInput *= normalizer;
    rightInput *= normalizer;

    const crouching = canControl && store.isCrouching;
    const running =
      canControl &&
      !crouching &&
      (inputRuntime.keys.has("ShiftLeft") || inputRuntime.keys.has("ShiftRight"));

    s.crouch += ((crouching ? 1 : 0) - s.crouch) * dampFactor(MOVE.crouchTransitionRate, dt);

    const yaw = cameraRuntime.yaw;
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    let wishDirX = forwardX * forwardInput + rightX * rightInput;
    let wishDirZ = forwardZ * forwardInput + rightZ * rightInput;
    const wishLen = Math.hypot(wishDirX, wishDirZ);
    if (wishLen > 1e-4) {
      wishDirX /= wishLen;
      wishDirZ /= wishLen;
    }

    /* ---------------- horizontal velocity ---------------- */
    const speedScale = def.speedScale;
    const walkSpeed = MOVE.walkSpeed * speedScale;
    const runSpeed = MOVE.runSpeed * speedScale;
    const crouchSpeed = MOVE.crouchSpeed * speedScale;
    const targetSpeed = hasInput
      ? (crouching ? crouchSpeed : running ? runSpeed : walkSpeed) * wishMagnitude
      : 0;
    const targetVx = wishDirX * targetSpeed;
    const targetVz = wishDirZ * targetSpeed;
    const accel = hasInput
      ? MOVE.acceleration * (s.grounded ? 1 : MOVE.airControl)
      : s.grounded
        ? MOVE.deceleration
        : 2.2;
    const dVx = targetVx - s.vx;
    const dVz = targetVz - s.vz;
    const dVel = Math.hypot(dVx, dVz);
    const maxDeltaV = accel * dt;
    if (dVel <= maxDeltaV) {
      s.vx = targetVx;
      s.vz = targetVz;
    } else if (dVel > 1e-6) {
      s.vx += (dVx / dVel) * maxDeltaV;
      s.vz += (dVz / dVel) * maxDeltaV;
    }

    /* ---------------- jump & gravity ---------------- */
    if (inputRuntime.jumpQueued) {
      s.jumpBuffer = canControl ? MOVE.jumpBufferTime : 0;
      inputRuntime.jumpQueued = false;
    }
    s.jumpBuffer = Math.max(0, s.jumpBuffer - dt);
    s.jumpCooldown = Math.max(0, s.jumpCooldown - dt);
    s.padCooldown = Math.max(0, s.padCooldown - dt);

    if (s.grounded) s.coyote = MOVE.coyoteTime;
    else s.coyote = Math.max(0, s.coyote - dt);

    if (canControl && s.jumpBuffer > 0 && (s.grounded || s.coyote > 0) && s.jumpCooldown <= 0) {
      s.vy = Math.sqrt(2 * MOVE.gravity * MOVE.jumpHeight);
      s.grounded = false;
      s.coyote = 0;
      s.jumpBuffer = 0;
      s.jumpCooldown = MOVE.jumpCooldown;
      if (store.isCrouching) store.setCrouching(false);
    }

    /* ---------------- jump pads (physics impulse) ---------------- */
    if (canControl && s.grounded && s.padCooldown <= 0) {
      const base = body.translation();
      for (const pad of JUMP_PADS) {
        const dx = base.x - pad.position[0];
        const dz = base.z - pad.position[2];
        const dy = base.y - pad.position[1];
        if (
          dx * dx + dz * dz <= (pad.radius + 0.35) * (pad.radius + 0.35) &&
          Math.abs(dy) < 1.0
        ) {
          // Real velocity impulse: upward launch + forward push toward the roof.
          s.vy = pad.launchVelocity;
          s.vx = pad.forward[0] * pad.forwardSpeed;
          s.vz = pad.forward[1] * pad.forwardSpeed;
          s.grounded = false;
          s.coyote = 0;
          s.jumpBuffer = 0;
          s.padCooldown = pad.cooldown;
          playerRuntime.jumpPadNonce += 1;
          break;
        }
      }
    }

    if (s.grounded && s.vy <= 0) {
      s.vy = -2.5;
    } else {
      s.vy -= MOVE.gravity * dt;
    }
    s.vy = Math.max(s.vy, -55);

    /* ---------------- collide & move ---------------- */
    const base = body.translation();
    const desired = { x: s.vx * dt, y: s.vy * dt, z: s.vz * dt };
    controller.computeColliderMovement(collider, desired);
    const corrected = controller.computedMovement();
    let grounded = controller.computedGrounded();

    if (grounded && s.vy < 0) s.vy = 0;
    if (s.vy > 0 && corrected.y < desired.y - 0.0005) s.vy = 0;
    s.speed = Math.hypot(corrected.x, corrected.z) / dt;

    const nextX = base.x + corrected.x;
    let nextY = base.y + corrected.y;
    const nextZ = base.z + corrected.z;

    // Ground safety net: if the controller ever lets the capsule dip through
    // a walkable surface (steep trimesh seams, low frame rates, fast falls),
    // pull the feet back up onto that surface instead of sinking underground.
    if (s.vy <= 0.01) {
      const rayStartY = base.y + 0.5;
      const ray = new rapier.Ray(
        { x: nextX, y: rayStartY, z: nextZ },
        { x: 0, y: -1, z: 0 },
      );
      const hit = world.castRay(
        ray,
        5.0,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (candidate) =>
          candidate.handle !== collider.handle && candidate.shape?.type !== 2,
      );
      if (hit) {
        const groundY = rayStartY - hit.timeOfImpact;
        if (nextY < groundY - 0.001) {
          nextY = groundY;
          if (s.vy < 0) s.vy = 0;
          grounded = true;
        }
      }
    }

    s.grounded = grounded;
    body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

    /* ---------------- facing ---------------- */
    if (hasInput && (wishDirX !== 0 || wishDirZ !== 0)) {
      s.targetFacing = Math.atan2(wishDirX, wishDirZ);
    }
    s.facing = dampAngle(s.facing, s.targetFacing, MOVE.turnSpeed, dt);
    if (visualRef.current) {
      const visual = visualRef.current;
      visual.rotation.y = s.facing + def.modelYawOffset;
      visual.rotation.x = s.crouch * WORLD.character.crouchLean;
      visual.scale.y = 1 - (1 - WORLD.character.crouchHeightScale) * s.crouch;
    }

    /* ---------------- animation state ---------------- */
    let nextAnim: AnimationState = "idle";
    if (!grounded) nextAnim = "jump";
    else if (s.speed > runSpeed * 0.68) nextAnim = "run";
    else if (s.speed > 0.6) nextAnim = "walk";
    applyAnim(nextAnim);

    /* ---------------- runtime mirror ---------------- */
    playerRuntime.x = nextX;
    playerRuntime.y = nextY;
    playerRuntime.z = nextZ;
    playerRuntime.facing = s.facing;
    playerRuntime.speed = s.speed;
    playerRuntime.crouch = s.crouch;
    playerRuntime.grounded = grounded;
    playerRuntime.ready = true;
    playerRuntime.viewDirX = forwardX;
    playerRuntime.viewDirZ = forwardZ;

    /* ---------------- zone + proximity (throttled) ---------------- */
    s.proxTimer += dt;
    if (s.proxTimer >= 0.1) {
      s.proxTimer = 0;

      let zoneId = WILD_ZONE.id;
      let bestZone = Infinity;
      for (const zone of zones) {
        const dzx = nextX - zone.center[0];
        const dzz = nextZ - zone.center[1];
        const ratio = Math.hypot(dzx, dzz) / zone.radius;
        if (ratio <= 1 && ratio < bestZone) {
          bestZone = ratio;
          zoneId = zone.id;
        }
      }
      if (zoneId !== s.zoneId) {
        s.zoneId = zoneId;
        store.setZone(zoneId);
      }

      if (canControl) {
        let nearestId: string | null = null;
        let bestRatio = Infinity;
        for (const point of interactions) {
          const dx = nextX - point.position[0];
          const dz = nextZ - point.position[2];
          const dy = Math.abs(nextY - point.position[1]);
          const dist = Math.hypot(dx, dz);
          if (dist <= point.radius && dy < 7.5) {
            const ratio = dist / point.radius;
            if (ratio < bestRatio) {
              bestRatio = ratio;
              nearestId = point.id;
            }
          }
        }
        if (nearestId !== usePortalStore.getState().nearestInteractionId) {
          store.setNearestInteraction(nearestId);
        }
      }
    }

    /* ---------------- fell off the island? ---------------- */
    if (!s.respawnPending && (nextY < WORLD.killY || !isInsideWorld(nextX, nextZ))) {
      s.respawnPending = true;
      store.requestRespawn();
    }
  });

  /* --------------------------- animation mixer --------------------- */
  useFrame((_, delta) => {
    const store = usePortalStore.getState();
    const frozen =
      store.activePanel !== null ||
      store.activeNpcId !== null ||
      store.isPaused ||
      store.isQuickNavOpen;
    if (frozen) return;

    const s = memoryRef.current;
    const speedScale = def.speedScale;
    const walkRefSpeed = (MOVE.walkSpeed + (MOVE.crouchSpeed - MOVE.walkSpeed) * s.crouch) * speedScale;
    const walk = actions.walk;
    const run = actions.run;
    if (walk) {
      walk.setEffectiveTimeScale(
        clamp(s.speed / walkRefSpeed, 0.55, 1.4) * WORLD.character.animationSpeed,
      );
    }
    if (run) {
      run.setEffectiveTimeScale(
        clamp(s.speed / (MOVE.runSpeed * speedScale), 0.65, 1.3) *
          WORLD.character.animationSpeed *
          WORLD.character.runAnimationBoost,
      );
    }
    mixer.update(Math.min(delta, 0.05));
  });

  /* --------------------------- keyboard ---------------------------- */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const store = usePortalStore.getState();
      const active =
        store.phase === "playing" &&
        store.activePanel === null &&
        store.activeNpcId === null &&
        !store.isPaused &&
        !store.isQuickNavOpen;
      if (!active) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) inputRuntime.jumpQueued = true;
        return;
      }
      if (CROUCH_KEYS.has(event.code)) {
        if (!event.repeat) store.toggleCrouch();
        return;
      }
      if (MOVE_KEYS.has(event.code)) {
        inputRuntime.keys.add(event.code);
        if (event.code.startsWith("Arrow")) event.preventDefault();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      inputRuntime.keys.delete(event.code);
    };
    const onBlur = () => inputRuntime.reset();
    const onVisibility = () => {
      if (document.hidden) inputRuntime.reset();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      inputRuntime.reset();
    };
  }, []);

  /* ---------------------- teleport / respawn ----------------------- */
  const teleport = usePortalStore((state) => state.teleport);

  useEffect(() => {
    const body = bodyRef.current;
    const [x, y, z] = teleport?.position ?? spawnPosition;
    const s = memoryRef.current;

    s.vx = 0;
    s.vz = 0;
    s.vy = 0;
    s.speed = 0;
    s.crouch = 0;
    s.grounded = false;
    s.coyote = 0;
    s.jumpBuffer = 0;
    s.jumpCooldown = 0;
    s.padCooldown = 0;
    s.respawnPending = false;
    s.lastTime = 0;
    s.proxTimer = 0;
    s.zoneId = "";
    s.anim = "idle";

    const teleportYaw = teleport?.cameraYaw ?? WORLD.spawn.cameraYaw;
    s.facing = teleportYaw + Math.PI;
    s.targetFacing = s.facing;

    if (body) {
      body.setTranslation({ x, y, z }, true);
      body.setNextKinematicTranslation({ x, y, z });
    }

    cameraRuntime.yaw = teleportYaw;
    cameraRuntime.pitch = WORLD.camera.pitch;
    cameraRuntime.targetDistance = WORLD.camera.distance;
    cameraRuntime.distance = WORLD.camera.distance;
    cameraRuntime.snapNonce += 1;

    playerRuntime.x = x;
    playerRuntime.y = y;
    playerRuntime.z = z;
    playerRuntime.facing = s.facing;
    playerRuntime.speed = 0;
    playerRuntime.crouch = 0;
    playerRuntime.grounded = false;
    playerRuntime.anim = "idle";
    playerRuntime.viewDirX = -Math.sin(teleportYaw);
    playerRuntime.viewDirZ = -Math.cos(teleportYaw);

    if (visualRef.current) {
      visualRef.current.rotation.y = s.facing + def.modelYawOffset;
      visualRef.current.rotation.x = 0;
      visualRef.current.scale.set(1, 1, 1);
    }
    const currentActions = actionsRef.current;
    for (const key of Object.keys(currentActions) as AnimationState[]) {
      currentActions[key]?.stop();
    }
    const idle = currentActions.idle ?? currentActions.walk;
    idle?.reset().setEffectiveWeight(1).play();
    mixerRef.current.setTime(0);
  }, [teleport, def.modelYawOffset]);

  /* Character mount / switch: refresh runtime height + restart animations cleanly.
     Also restarts clips after React StrictMode's dev-only cleanup cycle. */
  useEffect(() => {
    playerRuntime.characterHeight = def.height;
    for (const key of Object.keys(actions) as AnimationState[]) {
      actions[key]?.stop();
    }
    const idle = actions.idle ?? actions.walk;
    idle?.reset().setEffectiveWeight(1).play();
    mixer.setTime(0);
    memoryRef.current.anim = "idle";
    memoryRef.current.speed = 0;
    if (visualRef.current) {
      visualRef.current.rotation.x = 0;
      visualRef.current.scale.set(1, 1, 1);
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [actions, mixer, def]);

  /* --------------------------- view mode --------------------------- */
  const viewMode = usePortalStore((state) => state.viewMode);

  useEffect(() => {
    const visible = viewMode !== "first";
    playerRuntime.characterVisible = visible;
    if (visualRef.current) visualRef.current.visible = visible;
  }, [viewMode, visual]);

  /* --------------------------- mount init -------------------------- */
  useEffect(() => {
    const s = memoryRef.current;
    const [x, y, z] = spawnPosition;
    s.facing = WORLD.spawn.cameraYaw + Math.PI;
    s.targetFacing = s.facing;
    playerRuntime.x = x;
    playerRuntime.y = y;
    playerRuntime.z = z;
    playerRuntime.facing = s.facing;
    playerRuntime.characterHeight = def.height;
    if (visualRef.current) {
      visualRef.current.rotation.y = s.facing + def.modelYawOffset;
    }
    return () => {
      playerRuntime.ready = false;
      playerRuntime.colliderHandle = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleColliderRef = useCallback((collider: RapierCollider | null) => {
    colliderRef.current = collider;
    playerRuntime.colliderHandle = collider ? collider.handle : null;
  }, []);

  return (
    <RigidBody
      ref={bodyRef}
      name="player"
      type="kinematicPosition"
      colliders={false}
      position={spawnPosition}
      canSleep={false}
    >
      <CapsuleCollider
        key={def.id}
        ref={handleColliderRef}
        args={[capsuleHalfHeight, capsuleRadius]}
        position={[0, capsuleCenterY, 0]}
        friction={0}
        restitution={0}
      />
      <primitive ref={visualRef} object={visual} />
    </RigidBody>
  );
}
