"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import {
  CapsuleCollider,
  RigidBody,
  useBeforePhysicsStep,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import type { KinematicCharacterController } from "@dimforge/rapier3d-compat";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import {
  WILD_ZONE,
  WORLD,
  characterModels,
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
/*  • Visuals: the original Kenney character GLB + its skin + the       */
/*    Idle / Walk / Run / Jump animation GLBs from the same pack.       */
/*  • Physics: a kinematic capsule moved by Rapier's                     */
/*    KinematicCharacterController against the building's trimesh.      */
/*  • Movement runs in `useBeforePhysicsStep` so it stays perfectly     */
/*    in sync with Rapier; camera follow runs separately.               */
/* ------------------------------------------------------------------ */

const CHARACTER_CFG = WORLD.character;
const MOVE = WORLD.movement;

const ANIM_URLS = [
  CHARACTER_CFG.animations.idle,
  CHARACTER_CFG.animations.walk,
  CHARACTER_CFG.animations.run,
  CHARACTER_CFG.animations.jump,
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

/** Held for toggle-crouch (edge-triggered on keydown, not tracked as a movement key). */
const CROUCH_KEYS = new Set(["ControlLeft", "ControlRight"]);

const CAPSULE_CENTER_Y = CHARACTER_CFG.capsuleHalfHeight + CHARACTER_CFG.capsuleRadius;

interface ControllerMemory {
  vx: number;
  vz: number;
  vy: number;
  speed: number;
  /** Smoothed crouch blend (0 upright … 1 crouched). */
  crouch: number;
  grounded: boolean;
  coyote: number;
  jumpBuffer: number;
  jumpCooldown: number;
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
    facing: WORLD.spawn.cameraYaw + Math.PI,
    targetFacing: WORLD.spawn.cameraYaw + Math.PI,
    anim: "idle",
    zoneId: "",
    proxTimer: 0,
    respawnPending: false,
    lastTime: 0,
  };
}

export function PlayerController() {
  /* ----------------------------- assets ---------------------------- */
  const characterModelId = usePortalStore((state) => state.characterModel);
  const characterSkinId = usePortalStore((state) => state.characterSkin);
  const modelOption =
    characterModels.find((option) => option.id === characterModelId) ?? characterModels[0];
  const skinOption =
    characterSkins.find((option) => option.id === characterSkinId) ?? characterSkins[0];
  const characterGltf = useGLTF(modelOption.url);
  const skinTexture = useTexture(skinOption.url);
  const animationGltfs = useLoader(GLTFLoader, ANIM_URLS as unknown as string[]) as GLTF[];

  /* --------------------------- visual model ------------------------ */
  const { visual, clonedMaterials } = useMemo(() => {
    const root = cloneSkeleton(characterGltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    const scale = CHARACTER_CFG.height / rawHeight;

    skinTexture.colorSpace = THREE.SRGBColorSpace;
    skinTexture.anisotropy = 4;
    skinTexture.needsUpdate = true;

    const materials: THREE.Material[] = [];
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      // Skinned bounds are computed from the bind pose, so never cull the hero.
      mesh.frustumCulled = false;

      const source = (
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      ) as THREE.MeshStandardMaterial;
      const material = source.clone();
      material.map = skinTexture;
      material.color.set("#ffffff");
      material.roughness = 0.62;
      material.metalness = 0.04;
      material.needsUpdate = true;
      mesh.material = material;
      materials.push(material);
    });

    const wrapper = new THREE.Group();
    wrapper.name = "character-visual";
    // Yaw first, then pitch — lets the crouch lean tilt along the facing direction.
    wrapper.rotation.order = "YXZ";
    wrapper.add(root);
    root.scale.setScalar(scale);
    root.position.y = -bounds.min.y * scale;

    return { visual: wrapper, clonedMaterials: materials };
  }, [characterGltf, skinTexture]);

  useEffect(
    () => () => {
      clonedMaterials.forEach((material) => material.dispose());
    },
    [clonedMaterials],
  );

  /* --------------------------- animations -------------------------- */
  const clips = useMemo(() => {
    const pick = (gltf: GLTF | undefined, label: string): THREE.AnimationClip => {
      if (!gltf || gltf.animations.length === 0) {
        throw new Error(`Animation clip "${label}" is missing from its GLB file.`);
      }
      // Each Kenney animation GLB ships a zero-length "Targeting Pose" plus the real clip.
      return gltf.animations.reduce((longest, clip) =>
        clip.duration > longest.duration ? clip : longest,
      );
    };
    return {
      idle: pick(animationGltfs[0], "Idle"),
      walk: pick(animationGltfs[1], "Walk"),
      run: pick(animationGltfs[2], "Run"),
      jump: pick(animationGltfs[3], "Jump"),
    };
  }, [animationGltfs]);

  const { mixer, actions } = useMemo(() => {
    const newMixer = new THREE.AnimationMixer(visual);
    const make = (clip: THREE.AnimationClip, loop: boolean) => {
      const action = newMixer.clipAction(clip);
      if (loop) {
        action.setLoop(THREE.LoopRepeat, Infinity);
      } else {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      return action;
    };
    const map: Record<AnimationState, THREE.AnimationAction> = {
      idle: make(clips.idle, true),
      walk: make(clips.walk, true),
      run: make(clips.run, true),
      jump: make(clips.jump, false),
    };
    map.idle.play();
    return { mixer: newMixer, actions: map };
  }, [visual, clips]);

  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const mixerRef = useRef(mixer);
  mixerRef.current = mixer;

  useEffect(
    () => () => {
      // Only pause playback here. Uncaching the root would strip the mixer's
      // bindings, which breaks React Strict Mode's setup → cleanup → setup replay.
      mixer.stopAllAction();
    },
    [mixer],
  );

  /* ----------------------------- physics --------------------------- */
  const bodyRef = useRef<RapierRigidBody>(null);
  const colliderRef = useRef<RapierCollider>(null);
  const visualRef = useRef<THREE.Group>(null);
  const controllerRef = useRef<KinematicCharacterController | null>(null);
  const memoryRef = useRef<ControllerMemory>(createMemory());

  /* ------------------------- animation blending -------------------- */
  const applyAnim = useCallback(
    (next: AnimationState) => {
      const s = memoryRef.current;
      if (s.anim === next) return;
      const previous = actions[s.anim];
      const action = actions[next];
      const fade = next === "jump" ? 0.07 : s.anim === "jump" ? 0.16 : 0.2;
      action.reset();
      action.enabled = true;
      action.setEffectiveWeight(1);
      action.setEffectiveTimeScale(1);
      action.fadeIn(fade).play();
      previous.fadeOut(fade);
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
      // Future touch controls can inject analog values here.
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
    // Crouch takes priority over run: Shift is ignored while ducked.
    const running =
      canControl &&
      !crouching &&
      (inputRuntime.keys.has("ShiftLeft") || inputRuntime.keys.has("ShiftRight"));

    // Blend the crouch pose (character squash + camera look-at height) smoothly.
    s.crouch +=
      ((crouching ? 1 : 0) - s.crouch) * dampFactor(MOVE.crouchTransitionRate, dt);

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
    const targetSpeed = hasInput
      ? (crouching ? MOVE.crouchSpeed : running ? MOVE.runSpeed : MOVE.walkSpeed) *
        wishMagnitude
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

    if (s.grounded) s.coyote = MOVE.coyoteTime;
    else s.coyote = Math.max(0, s.coyote - dt);

    if (
      canControl &&
      s.jumpBuffer > 0 &&
      (s.grounded || s.coyote > 0) &&
      s.jumpCooldown <= 0
    ) {
      s.vy = Math.sqrt(2 * MOVE.gravity * MOVE.jumpHeight);
      s.grounded = false;
      s.coyote = 0;
      s.jumpBuffer = 0;
      s.jumpCooldown = MOVE.jumpCooldown;
      // Jumping from a crouch stands the explorer back up.
      if (store.isCrouching) store.setCrouching(false);
    }

    if (s.grounded && s.vy <= 0) {
      // A small downward push keeps the capsule glued to slopes and stairs.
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
    const grounded = controller.computedGrounded();

    if (grounded && s.vy < 0) s.vy = 0;
    if (s.vy > 0 && corrected.y < desired.y - 0.0005) s.vy = 0; // bumped a ceiling
    s.speed = Math.hypot(corrected.x, corrected.z) / dt;
    s.grounded = grounded;

    const nextX = base.x + corrected.x;
    const nextY = base.y + corrected.y;
    const nextZ = base.z + corrected.z;
    body.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });

    /* ---------------- facing ---------------- */
    if (hasInput && (wishDirX !== 0 || wishDirZ !== 0)) {
      s.targetFacing = Math.atan2(wishDirX, wishDirZ);
    }
    s.facing = dampAngle(s.facing, s.targetFacing, MOVE.turnSpeed, dt);
    if (visualRef.current) {
      const visual = visualRef.current;
      visual.rotation.y = s.facing + CHARACTER_CFG.modelYawOffset;
      // Crouch pose: squash toward the feet and lean slightly forward.
      visual.rotation.x = s.crouch * CHARACTER_CFG.crouchLean;
      visual.scale.y = 1 - (1 - CHARACTER_CFG.crouchHeightScale) * s.crouch;
    }

    /* ---------------- animation state ---------------- */
    let nextAnim: AnimationState = "idle";
    if (!grounded) nextAnim = "jump";
    else if (s.speed > MOVE.runSpeed * 0.68) nextAnim = "run";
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
    if (
      !s.respawnPending &&
      (nextY < WORLD.killY || !isInsideWorld(nextX, nextZ))
    ) {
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
    // While crouched, the Walk clip should play at its normal cadence for the slower
    // crouch speed, otherwise the short legs look like they are moonwalking.
    const walkRefSpeed =
      MOVE.walkSpeed + (MOVE.crouchSpeed - MOVE.walkSpeed) * s.crouch;
    actions.walk.setEffectiveTimeScale(
      clamp(s.speed / walkRefSpeed, 0.55, 1.35) * CHARACTER_CFG.animationSpeed,
    );
    actions.run.setEffectiveTimeScale(
      clamp(s.speed / MOVE.runSpeed, 0.65, 1.25) *
        CHARACTER_CFG.animationSpeed *
        CHARACTER_CFG.runAnimationBoost,
    );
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
        // Toggle rather than hold: this keeps Ctrl + W (which browsers reserve for
        // "close tab") out of the crouch-walk workflow — tap Ctrl, then move freely.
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
      visualRef.current.rotation.y = s.facing + CHARACTER_CFG.modelYawOffset;
      visualRef.current.rotation.x = 0;
      visualRef.current.scale.set(1, 1, 1);
    }
    // Reset every action so the explorer starts in a clean Idle pose.
    const currentActions = actionsRef.current;
    for (const key of Object.keys(currentActions) as AnimationState[]) {
      currentActions[key].stop();
    }
    currentActions.idle.reset().setEffectiveWeight(1).play();
    mixerRef.current.setTime(0);
  }, [teleport]);

  /* When the player picks a different character model or outfit, start its
     animation cleanly without moving the explorer. */
  useEffect(() => {
    for (const key of Object.keys(actions) as AnimationState[]) {
      actions[key].stop();
    }
    actions.idle.reset().setEffectiveWeight(1).play();
    mixer.setTime(0);
    memoryRef.current.anim = "idle";
  }, [actions, mixer]);

  /* --------------------------- view mode --------------------------- */
  const viewMode = usePortalStore((state) => state.viewMode);

  useEffect(() => {
    // First person looks through the explorer's eyes: hide the model so the camera
    // never renders the inside of the character's head / body.
    const visible = viewMode !== "first";
    playerRuntime.characterVisible = visible;
    if (visualRef.current) visualRef.current.visible = visible;
  }, [viewMode]);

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
    if (visualRef.current) {
      visualRef.current.rotation.y = s.facing + CHARACTER_CFG.modelYawOffset;
    }
    return () => {
      playerRuntime.ready = false;
      playerRuntime.colliderHandle = null;
    };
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
        ref={handleColliderRef}
        args={[CHARACTER_CFG.capsuleHalfHeight, CHARACTER_CFG.capsuleRadius]}
        position={[0, CAPSULE_CENTER_Y, 0]}
        friction={0}
        restitution={0}
      />
      <primitive ref={visualRef} object={visual} />
    </RigidBody>
  );
}
