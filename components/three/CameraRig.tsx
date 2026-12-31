"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { WORLD } from "@/data/world";
import { cameraRuntime, inputRuntime, playerRuntime } from "@/lib/runtime";
import { clamp, easeInOutCubic } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";
import type { ViewMode } from "@/types";

/* ------------------------------------------------------------------ */
/*  Camera rig                                                         */
/*                                                                     */
/*  • Welcome / loading: slow cinematic orbit around the floating isle. */
/*  • Playing: three perspectives on the same explorer —                */
/*      - "third"  behind the explorer (default orbit follow camera)   */
/*      - "first"  through the explorer's eyes (character model hidden)*/
/*      - "second" in front of the explorer, looking back at them      */
/*    Look with pointer lock (plain click captures the mouse) or drag,  */
/*    wheel zoom in the orbit views, and a physics ray cast that pulls  */
/*    the camera in front of any wall, roof or rock in the way.         */
/*  • Phase / view changes cross-fade between rigs.                     */
/* ------------------------------------------------------------------ */

const CAM = WORLD.camera;
const CINE = WORLD.cinematic;
const MIN_COLLISION_DISTANCE = 1.6;

interface CameraBlend {
  active: boolean;
  progress: number;
  duration: number;
  fromPosition: THREE.Vector3;
  fromQuaternion: THREE.Quaternion;
}

interface LookState {
  phase: string;
  activePanel: string | null;
  activeNpcId: string | null;
  isPaused: boolean;
  isQuickNavOpen: boolean;
}

/** The camera may be steered only while exploring with no panel / menu on top. */
function canLookNow(store: LookState): boolean {
  return (
    store.phase === "playing" &&
    store.activePanel === null &&
    store.activeNpcId === null &&
    !store.isPaused &&
    !store.isQuickNavOpen
  );
}

export function CameraRig() {
  const { camera, gl } = useThree();
  const { world, rapier } = useRapier();
  const phase = usePortalStore((state) => state.phase);
  const viewMode = usePortalStore((state) => state.viewMode);

  const refs = useRef({
    target: new THREE.Vector3(),
    smoothDistance: CAM.distance,
    initialised: false,
    prevPhase: "loading" as string,
    prevSnap: cameraRuntime.snapNonce,
    prevViewMode: usePortalStore.getState().viewMode as ViewMode,
    blend: {
      active: false,
      progress: 0,
      duration: 1,
      fromPosition: new THREE.Vector3(),
      fromQuaternion: new THREE.Quaternion(),
    } as CameraBlend,
    modeBlend: {
      active: false,
      progress: 0,
      duration: 1,
      fromPosition: new THREE.Vector3(),
      fromQuaternion: new THREE.Quaternion(),
    } as CameraBlend,
    desiredPosition: new THREE.Vector3(),
    desiredQuaternion: new THREE.Quaternion(),
    basePosition: new THREE.Vector3(),
    baseQuaternion: new THREE.Quaternion(),
    lookPosition: new THREE.Vector3(),
    lookMatrix: new THREE.Matrix4(),
    rayOrigin: { x: 0, y: 0, z: 0 },
    rayDirection: { x: 0, y: 0, z: 0 },
  }).current;

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const r = refs;
    const playing = phase === "playing";
    const phaseChanged = phase !== r.prevPhase;
    const phaseJustChanged = phaseChanged;
    const snapChanged = cameraRuntime.snapNonce !== r.prevSnap;
    const modeChanged = viewMode !== r.prevViewMode;

    /* ---------- phase transition bookkeeping ---------- */
    if (phaseChanged) {
      const shouldBlend = r.prevPhase !== "loading" && !(playing && snapChanged);
      if (shouldBlend) {
        r.blend.active = true;
        r.blend.progress = 0;
        r.blend.duration = playing ? CAM.introBlendSeconds : CAM.returnBlendSeconds;
        r.blend.fromPosition.copy(camera.position);
        r.blend.fromQuaternion.copy(camera.quaternion);
      } else {
        r.blend.active = false;
      }
      r.prevPhase = phase;
    }

    if (playing && snapChanged) {
      // Teleport: cut straight to the new location instead of flying across the island.
      r.blend.active = false;
      r.modeBlend.active = false;
      r.initialised = false;
    }

    /* ---------- view mode transition bookkeeping ---------- */
    if (modeChanged) {
      if (playing && !snapChanged && !phaseJustChanged) {
        // Fly smoothly from the current camera pose to the new perspective.
        r.modeBlend.active = true;
        r.modeBlend.progress = 0;
        r.modeBlend.duration = CAM.viewBlendSeconds;
        r.modeBlend.fromPosition.copy(camera.position);
        r.modeBlend.fromQuaternion.copy(camera.quaternion);
      } else {
        r.modeBlend.active = false;
      }
      r.prevViewMode = viewMode;
    }

    if (playing) {
      /* ---------- explorer-following rigs (third / first / second person) ---------- */
      const firstPerson = viewMode === "first";
      const crouch = playerRuntime.crouch;
      // Scale the rig to the active character so short and tall models both frame well.
      const charHeight = playerRuntime.characterHeight;
      const heightScale = charHeight / WORLD.character.height;
      const orbitHeight =
        (CAM.targetHeight + (CAM.crouchTargetHeight - CAM.targetHeight) * crouch) * heightScale;
      const eyeHeight = charHeight * (0.9 - 0.28 * crouch);
      const targetHeight = firstPerson ? eyeHeight : orbitHeight;
      const targetX = playerRuntime.x;
      const targetY = playerRuntime.y + targetHeight;
      const targetZ = playerRuntime.z;

      if (!r.initialised) {
        r.target.set(targetX, targetY, targetZ);
        r.smoothDistance = cameraRuntime.distance;
        r.initialised = true;
      } else if (firstPerson || modeChanged) {
        // First person must track the eye exactly; a view change recentres the pivot.
        r.target.set(targetX, targetY, targetZ);
      } else {
        const k = 1 - Math.exp(-CAM.followSmooth * delta);
        r.target.x += (targetX - r.target.x) * k;
        r.target.y += (targetY - r.target.y) * k;
        r.target.z += (targetZ - r.target.z) * k;
      }

      // Smooth zoom toward the wheel target (orbit views only).
      cameraRuntime.distance +=
        (cameraRuntime.targetDistance - cameraRuntime.distance) * (1 - Math.exp(-10 * delta));

      const yaw = cameraRuntime.yaw;
      const pitch = firstPerson
        ? clamp(cameraRuntime.pitch, -CAM.firstPersonPitchLimit, CAM.firstPersonPitchLimit)
        : cameraRuntime.pitch;
      const cosPitch = Math.cos(pitch);
      const dirX = Math.sin(yaw) * cosPitch;
      const dirY = Math.sin(pitch);
      const dirZ = Math.cos(yaw) * cosPitch;

      if (firstPerson) {
        // Through the explorer's eyes, looking along the camera's forward direction (-dir).
        r.desiredPosition.set(r.target.x, r.target.y, r.target.z);
        r.lookPosition.set(r.target.x - dirX, r.target.y - dirY, r.target.z - dirZ);
        r.lookMatrix.lookAt(r.desiredPosition, r.lookPosition, camera.up);
        r.desiredQuaternion.setFromRotationMatrix(r.lookMatrix);
        r.smoothDistance = 0;
      } else {
        // Third person sits behind the explorer (+dir); second person sits in front
        // of them (-dir horizontally, still raised by pitch) and looks back at them.
        const sign = viewMode === "second" ? -1 : 1;
        const rayX = dirX * sign;
        const rayY = dirY;
        const rayZ = dirZ * sign;

        // Pull the camera in when a wall / roof / rock sits between it and the player.
        let allowed = cameraRuntime.distance;
        const excludeHandle = playerRuntime.colliderHandle;
        r.rayOrigin.x = r.target.x;
        r.rayOrigin.y = r.target.y;
        r.rayOrigin.z = r.target.z;
        r.rayDirection.x = rayX;
        r.rayDirection.y = rayY;
        r.rayDirection.z = rayZ;
        const ray = new rapier.Ray(r.rayOrigin, r.rayDirection);
        const hit = world.castRay(
          ray,
          cameraRuntime.distance,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          // Skip the player's own capsule (shape type 2) by shape, not by handle:
          // the handle changes / can go stale when the character model changes.
          (collider) => collider.shape?.type !== 2 && collider.handle !== excludeHandle,
        );
        if (hit) {
          allowed = clamp(
            hit.timeOfImpact - CAM.collisionPadding,
            MIN_COLLISION_DISTANCE,
            cameraRuntime.distance,
          );
        }

        if (!r.initialised || snapChanged || modeChanged) {
          r.smoothDistance = allowed;
        } else if (allowed < r.smoothDistance) {
          // Snap inward quickly so walls never cut through the view.
          r.smoothDistance +=
            (allowed - r.smoothDistance) * (1 - Math.exp(-CAM.clampSmooth * delta));
        } else {
          // Ease back out gently once the obstruction is gone.
          r.smoothDistance +=
            (allowed - r.smoothDistance) * (1 - Math.exp(-CAM.expandSmooth * delta));
        }

        r.desiredPosition.set(
          r.target.x + rayX * r.smoothDistance,
          r.target.y + rayY * r.smoothDistance,
          r.target.z + rayZ * r.smoothDistance,
        );
        r.lookMatrix.lookAt(r.desiredPosition, r.target, camera.up);
        r.desiredQuaternion.setFromRotationMatrix(r.lookMatrix);
      }
    } else {
      /* ---------- cinematic orbit (loading + welcome) ---------- */
      const angle = CINE.startAngle + state.clock.elapsedTime * CINE.speed;
      r.desiredPosition.set(
        CINE.center[0] + Math.sin(angle) * CINE.radius,
        CINE.height + Math.sin(angle * 0.7) * 6,
        CINE.center[2] + Math.cos(angle) * CINE.radius,
      );
      r.lookPosition.set(CINE.lookAt[0], CINE.lookAt[1], CINE.lookAt[2]);
      r.lookMatrix.lookAt(r.desiredPosition, r.lookPosition, camera.up);
      r.desiredQuaternion.setFromRotationMatrix(r.lookMatrix);
    }

    /* ---------- apply (phase blend → view-mode blend → camera) ---------- */
    if (r.blend.active) {
      r.blend.progress = Math.min(1, r.blend.progress + delta / r.blend.duration);
      const eased = easeInOutCubic(r.blend.progress);
      r.basePosition.lerpVectors(r.blend.fromPosition, r.desiredPosition, eased);
      r.baseQuaternion.slerpQuaternions(r.blend.fromQuaternion, r.desiredQuaternion, eased);
      if (r.blend.progress >= 1) r.blend.active = false;
    } else {
      r.basePosition.copy(r.desiredPosition);
      r.baseQuaternion.copy(r.desiredQuaternion);
    }

    if (r.modeBlend.active) {
      r.modeBlend.progress = Math.min(1, r.modeBlend.progress + delta / r.modeBlend.duration);
      const eased = easeInOutCubic(r.modeBlend.progress);
      camera.position.lerpVectors(r.modeBlend.fromPosition, r.basePosition, eased);
      camera.quaternion.slerpQuaternions(r.modeBlend.fromQuaternion, r.baseQuaternion, eased);
      if (r.modeBlend.progress >= 1) r.modeBlend.active = false;
    } else {
      camera.position.copy(r.basePosition);
      camera.quaternion.copy(r.baseQuaternion);
    }

    r.prevSnap = cameraRuntime.snapNonce;
  });

  /* ---------------------- mouse / touch look ----------------------- */
  useEffect(() => {
    const dom = gl.domElement;
    let pointerId: number | null = null;
    let lastX = 0;
    let lastY = 0;
    let dragDistance = 0;
    /**
     * True when the mouse was captured and only a modal took the cursor away:
     * closing that modal hands the capture straight back.
     */
    let relockAfterModal = false;
    /** Tracks whether looking was allowed on the previous store change. */
    let wasCanLook = canLookNow(usePortalStore.getState());

    const canLook = () => canLookNow(usePortalStore.getState());

    const rotate = (dx: number, dy: number) => {
      const store = usePortalStore.getState();
      const sensitivity =
        CAM.mouseSensitivity * (store.settings.lookSensitivity || 1);
      cameraRuntime.yaw -= dx * sensitivity;
      if (store.viewMode === "first") {
        // First person: mouse up looks up, mouse down looks down.
        cameraRuntime.pitch = clamp(
          cameraRuntime.pitch + dy * sensitivity,
          -CAM.firstPersonPitchLimit,
          CAM.firstPersonPitchLimit,
        );
      } else {
        // Orbit views: mouse up raises the camera around the explorer.
        cameraRuntime.pitch = clamp(
          cameraRuntime.pitch - dy * sensitivity,
          CAM.minPitch,
          CAM.maxPitch,
        );
      }
    };

    const requestLock = () => {
      if (document.pointerLockElement === dom) return;
      try {
        const result = dom.requestPointerLock() as unknown;
        // Newer browsers return a promise that rejects if the lock is refused
        // (e.g. Chrome's short cooldown right after the user pressed Esc).
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch(() => undefined);
        }
      } catch {
        /* Older browsers throw synchronously when pointer lock is unavailable. */
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      if (!canLook()) return;
      // While the mouse is captured, movement rotates the camera directly — no drag needed.
      if (document.pointerLockElement === dom) return;
      if (event.pointerType === "mouse" && event.button !== 0 && event.button !== 2) {
        return;
      }
      // Capture the mouse on the first press, so one click keeps the look locked
      // with no button held. If the browser refuses the lock, the drag below still works.
      if (
        event.pointerType === "mouse" &&
        event.button === 0 &&
        !inputRuntime.hoveringInteractable
      ) {
        requestLock();
      }
      inputRuntime.dragging = true;
      pointerId = event.pointerId;
      lastX = event.clientX;
      lastY = event.clientY;
      dragDistance = 0;
      try {
        dom.setPointerCapture(event.pointerId);
      } catch {
        // The pointer can already be gone (or locked) when capture is requested.
      }
      dom.style.cursor = "grabbing";
      event.preventDefault();
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!inputRuntime.dragging || event.pointerId !== pointerId) return;
      if (!canLook() || document.pointerLockElement === dom) {
        inputRuntime.dragging = false;
        return;
      }
      const dx = event.clientX - lastX;
      const dy = event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      dragDistance += Math.abs(dx) + Math.abs(dy);
      rotate(dx, dy);
    };

    const finishDrag = (event: PointerEvent) => {
      if (!inputRuntime.dragging) return;
      inputRuntime.dragging = false;
      inputRuntime.lastDragDistance = dragDistance;
      if (
        pointerId !== null &&
        dom.hasPointerCapture(pointerId) &&
        event.pointerId === pointerId
      ) {
        dom.releasePointerCapture(pointerId);
      }
      pointerId = null;
      const wasClick = dragDistance < 8;
      dom.style.cursor = canLook() ? "grab" : "default";

      // Fallback: if the lock request on press was refused, a plain left click
      // asks again. Dragging still works whenever the cursor is free.
      if (
        wasClick &&
        event.type === "pointerup" &&
        event.pointerType === "mouse" &&
        event.button === 0 &&
        canLook() &&
        !inputRuntime.hoveringInteractable &&
        document.pointerLockElement !== dom
      ) {
        requestLock();
      }
    };

    /* Pointer lock: raw mouse movement rotates the camera while no button is held. */
    const onMouseMove = (event: MouseEvent) => {
      if (document.pointerLockElement !== dom) return;
      if (!canLook()) return;
      // Clamp rare browser spikes so the view never snaps.
      const dx = clamp(event.movementX || 0, -180, 180);
      const dy = clamp(event.movementY || 0, -180, 180);
      if (dx === 0 && dy === 0) return;
      rotate(dx, dy);
    };

    const onLockChange = () => {
      const locked = document.pointerLockElement === dom;
      inputRuntime.pointerLocked = locked;
      const store = usePortalStore.getState();
      store.setPointerLocked(locked);
      if (locked) {
        relockAfterModal = false;
        store.setPointerLockPending(false);
        // Any in-flight drag is superseded by the capture.
        if (pointerId !== null && dom.hasPointerCapture(pointerId)) {
          dom.releasePointerCapture(pointerId);
        }
        inputRuntime.dragging = false;
        pointerId = null;
        dom.style.cursor = "none";
      } else {
        inputRuntime.hoveringInteractable = false;
        const canLook = canLookNow(store);
        dom.style.cursor = canLook ? "grab" : "default";
        if (canLook) {
          // The cursor is free while the game is playable again. If we still owe the
          // player a recapture (modal closed faster than the unlock event arrived), ask now;
          // otherwise the player released the mouse on purpose (Esc) — keep the cursor free.
          const wanted = relockAfterModal;
          relockAfterModal = false;
          if (wanted) {
            requestLock();
          } else {
            store.setPointerLockPending(false);
          }
        } else {
          // A panel / menu took the cursor while we were captured: remember to
          // hand the capture back as soon as the player closes it.
          relockAfterModal = true;
          store.setPointerLockPending(true);
        }
      }
    };

    const onLockError = () => {
      // Lock was refused (no user activation, iframe policy, cooldown…) — keep drag-to-look.
      // If a capture was pending, `pointerLockPending` stays true so the HUD asks for a click.
      inputRuntime.pointerLocked = false;
      usePortalStore.getState().setPointerLocked(false);
    };

    /**
     * Keep the pointer-lock state in sync with modals:
     * • Opening a panel / Quick Nav while captured frees the cursor for the UI and remembers
     *   the capture should come back once the modal closes.
     * • Closing that modal happens inside the click / key press handler, so requesting the
     *   lock here still counts as a user gesture and the browser accepts the recapture.
     */
    const onStoreChange = () => {
      const store = usePortalStore.getState();
      const can = canLookNow(store);
      const locked = document.pointerLockElement === dom;
      if (!can && locked) {
        // Panel / pause menu / Quick Nav took the cursor: remember to recapture on close.
        relockAfterModal = true;
        store.setPointerLockPending(true);
        document.exitPointerLock();
      } else if (can && relockAfterModal) {
        if (!locked) {
          relockAfterModal = false;
          store.setPointerLockPending(false);
          requestLock();
        }
        // else: the unlock event is still on its way; onLockChange will hand the capture back.
      } else if (can && !wasCanLook && !locked) {
        // Started exploring or just closed a menu: keep the mouse captured so moving
        // the mouse always rotates the camera (no click-and-hold needed).
        requestLock();
      } else if (store.phase !== "playing") {
        relockAfterModal = false;
        store.setPointerLockPending(false);
      }
      wasCanLook = can;
    };
    const unsubscribe = usePortalStore.subscribe(onStoreChange);

    const onWheel = (event: WheelEvent) => {
      if (!canLook()) return;
      // Zoom only applies to the orbit views; first person has no camera distance.
      if (usePortalStore.getState().viewMode === "first") return;
      cameraRuntime.targetDistance = clamp(
        cameraRuntime.targetDistance + event.deltaY * CAM.wheelSensitivity,
        CAM.minDistance,
        CAM.maxDistance,
      );
      event.preventDefault();
    };

    const onContextMenu = (event: MouseEvent) => event.preventDefault();

    dom.style.cursor = "grab";
    dom.style.touchAction = "none";
    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", finishDrag);
    window.addEventListener("pointercancel", finishDrag);
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("pointerlockchange", onLockChange);
    document.addEventListener("pointerlockerror", onLockError);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("contextmenu", onContextMenu);

    return () => {
      unsubscribe();
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", finishDrag);
      window.removeEventListener("pointercancel", finishDrag);
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("pointerlockchange", onLockChange);
      document.removeEventListener("pointerlockerror", onLockError);
      dom.removeEventListener("wheel", onWheel);
      dom.removeEventListener("contextmenu", onContextMenu);
      if (document.pointerLockElement === dom) document.exitPointerLock();
      inputRuntime.pointerLocked = false;
      usePortalStore.getState().setPointerLocked(false);
      dom.style.cursor = "";
      inputRuntime.dragging = false;
    };
  }, [gl]);

  /* Cursor reflects whether the camera can currently be dragged. */
  const overlayBlocking = usePortalStore(
    (state) => state.activePanel !== null || state.activeNpcId !== null || state.isPaused || state.isQuickNavOpen,
  );
  useEffect(() => {
    const dom = gl.domElement;
    if (inputRuntime.pointerLocked) return; // captured: the browser hides the cursor
    if (phase !== "playing" || overlayBlocking) {
      dom.style.cursor = "default";
      return;
    }
    dom.style.cursor = inputRuntime.hoveringInteractable ? "pointer" : "grab";
  }, [gl, phase, overlayBlocking]);

  return null;
}
