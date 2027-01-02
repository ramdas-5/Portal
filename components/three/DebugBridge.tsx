"use client";

import { useThree } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect } from "react";
import * as THREE from "three";
import { WORLD, interactions, isInsideWorld } from "@/data/world";
import { cameraRuntime, inputRuntime, npcRuntime, petRuntime, playerRuntime } from "@/lib/runtime";
import { navGrid } from "@/lib/navigation";
import { HOUSES } from "@/data/houses";
import { generateFurnitureLayout } from "@/lib/houseLayout";
import { clamp } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";
import type { SectionId, Vec3, ViewMode } from "@/types";

/* ------------------------------------------------------------------ */
/*  Test / QA bridge — only enabled with ?debug=1 in the URL.          */
/*  It exposes read-only snapshots plus a few safe actions so the      */
/*  experience can be exercised end-to-end by automated browser tests. */
/* ------------------------------------------------------------------ */

export interface PortalDebugApi {
  snapshot: () => Record<string, unknown>;
  setCamera: (yaw: number, pitch?: number, distance?: number) => void;
  teleport: (position: Vec3, cameraYaw?: number) => void;
  start: () => void;
  travelTo: (section: SectionId, openPanel?: boolean) => void;
  openPanel: (section: SectionId) => void;
  closePanel: () => void;
  pause: () => void;
  resume: () => void;
  openQuickNav: () => void;
  closeQuickNav: () => void;
  returnToTitle: () => void;
  restart: () => void;
  jump: () => void;
  /** Toggle the Ctrl crouch state (same action as pressing Ctrl). */
  toggleCrouch: () => void;
  /** Switch the camera perspective: "third" (behind), "first" (eyes) or "second" (front). */
  setViewMode: (mode: ViewMode) => void;
  /** Cycle the camera perspective like pressing V. */
  cycleViewMode: () => void;
  /** Cast a ray from a world point along a direction; returns distance to the first hit. */
  raycast: (origin: Vec3, direction: Vec3, maxDistance?: number) => number | null;
  /** Cast a ray that only hits the island map mesh (ignores houses / dynamic bodies). */
  mapRaycast: (origin: Vec3, direction: Vec3, maxDistance?: number) => number | null;
  /** Nearest reachable navigation cell to a world XZ point (ground height). */
  navInfo: (x: number, z: number) => { x: number; y: number; z: number; idx: number } | null;
  /** Send the player to a point below the island to exercise fall recovery. */
  dropPlayer: () => void;
  /** Project a world-space point to viewport pixels (for pointer-driven tests). */
  project: (position: Vec3) => { x: number; y: number; ndcZ: number; inView: boolean };
}

declare global {
  interface Window {
    __PORTAL_DEBUG__?: PortalDebugApi;
  }
}

export function DebugBridge() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const { world, rapier } = useRapier();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("debug") !== "1") return;

    const api: PortalDebugApi = {
      snapshot: () => {
        const s = usePortalStore.getState();
        const camDir = new THREE.Vector3();
        camera.getWorldDirection(camDir);
        const targetHeight =
          WORLD.camera.targetHeight +
          (WORLD.camera.crouchTargetHeight - WORLD.camera.targetHeight) * playerRuntime.crouch;
        // Mirror the character-scaled first-person eye height used by CameraRig.
        const eyeHeight = playerRuntime.characterHeight * (0.9 - 0.28 * playerRuntime.crouch);
        return {
          phase: s.phase,
          assetsReady: s.assetsReady,
          activePanel: s.activePanel,
          isPaused: s.isPaused,
          isQuickNavOpen: s.isQuickNavOpen,
          isCrouching: s.isCrouching,
          viewMode: s.viewMode,
          view: {
            mode: s.viewMode,
            eyeHeight,
            characterVisible: playerRuntime.characterVisible,
          },
          pointerLocked: document.pointerLockElement !== null,
          pointerLockedStore: s.isPointerLocked,
          pointerLockPending: s.pointerLockPending,
          nearestInteractionId: s.nearestInteractionId,
          nearestNpcId: s.nearestNpcId,
          activeNpcId: s.activeNpcId,
          characterId: s.characterId,
          characterHeight: playerRuntime.characterHeight,
          jumpPadNonce: playerRuntime.jumpPadNonce,
          npcs: npcRuntime.positions,
          pets: petRuntime.positions,
          furniture: HOUSES.map((house) => {
            const placements = generateFurnitureLayout(house);
            return {
              id: house.id,
              items: placements.map((p) => `${p.roomId}:${p.assetId}`),
              placements: placements.map((p) => ({
                assetId: p.assetId,
                x: +p.x.toFixed(2),
                y: +p.y.toFixed(2),
                z: +p.z.toFixed(2),
                yaw: +p.yaw.toFixed(2),
                halfX: +p.halfX.toFixed(2),
                halfZ: +p.halfZ.toFixed(2),
                height: +p.height.toFixed(2),
                solid: p.solid,
              })),
            };
          }),
          nav: {
            ready: navGrid.ready,
            progress: navGrid.progress,
            walkable: navGrid.walkableList?.length ?? 0,
            main: navGrid.mainList?.length ?? 0,
            reject: navGrid.reject,
            playerCollider: playerRuntime.colliderHandle,
          },
          zoneId: s.zoneId,
          teleportNonce: s.teleport?.nonce ?? null,
          transitionKey: s.transitionKey,
          respawnNonce: s.respawnNonce,
          settings: s.settings,
          player: {
            x: playerRuntime.x,
            y: playerRuntime.y,
            z: playerRuntime.z,
            facing: playerRuntime.facing,
            speed: playerRuntime.speed,
            crouch: playerRuntime.crouch,
            targetHeight,
            grounded: playerRuntime.grounded,
            anim: playerRuntime.anim,
            ready: playerRuntime.ready,
            insideWorld: isInsideWorld(playerRuntime.x, playerRuntime.z),
          },
          camera: {
            yaw: cameraRuntime.yaw,
            pitch: cameraRuntime.pitch,
            distance: cameraRuntime.distance,
            targetDistance: cameraRuntime.targetDistance,
            position: camera.position.toArray(),
            direction: camDir.toArray(),
            // Actual orbit distance after collision pull-in (differs from `distance` near walls).
            offsetDistance: playerRuntime.ready
              ? camera.position.distanceTo(
                  new THREE.Vector3(
                    playerRuntime.x,
                    playerRuntime.y + targetHeight,
                    playerRuntime.z,
                  ),
                )
              : camera.position.length(),
          },
          keys: Array.from(inputRuntime.keys),
          interactions: interactions.map((p) => {
            const dx = playerRuntime.x - p.position[0];
            const dz = playerRuntime.z - p.position[2];
            const dy = playerRuntime.y - p.position[1];
            return {
              id: p.id,
              section: p.section,
              landmark: p.landmark,
              distance: Math.hypot(dx, dz),
              dy,
              inRadius: Math.hypot(dx, dz) <= p.radius,
              approachDistance: Math.hypot(
                p.approach[0] - p.position[0],
                p.approach[2] - p.position[2],
              ),
            };
          }),
        };
      },
      setCamera: (yaw, pitch, distance) => {
        cameraRuntime.yaw = yaw;
        if (typeof pitch === "number") {
          cameraRuntime.pitch = clamp(pitch, 0.04, 1.05);
        }
        if (typeof distance === "number") {
          cameraRuntime.targetDistance = clamp(distance, 7, 26);
        }
      },
      teleport: (position, cameraYaw) => {
        cameraRuntime.snapNonce += 1;
        usePortalStore.setState({
          teleport: {
            nonce: Date.now(),
            position,
            cameraYaw: cameraYaw ?? cameraRuntime.yaw,
          },
        });
      },
      start: () => usePortalStore.getState().startExperience(),
      travelTo: (section, openPanel = true) =>
        usePortalStore.getState().travelTo(section, openPanel),
      openPanel: (section) => usePortalStore.getState().openPanel(section),
      closePanel: () => usePortalStore.getState().closePanel(),
      pause: () => usePortalStore.getState().pause(),
      resume: () => usePortalStore.getState().resume(),
      openQuickNav: () => usePortalStore.getState().openQuickNav(),
      closeQuickNav: () => usePortalStore.getState().closeQuickNav(),
      returnToTitle: () => usePortalStore.getState().returnToTitle(),
      restart: () => usePortalStore.getState().restartExploration(),
      jump: () => {
        inputRuntime.jumpQueued = true;
      },
      toggleCrouch: () => usePortalStore.getState().toggleCrouch(),
      setViewMode: (mode) => usePortalStore.getState().setViewMode(mode),
      cycleViewMode: () => usePortalStore.getState().cycleViewMode(),
      raycast: (origin, direction, maxDistance = 60) => {
        const dir = new THREE.Vector3(...direction).normalize();
        const ray = new rapier.Ray(
          { x: origin[0], y: origin[1], z: origin[2] },
          { x: dir.x, y: dir.y, z: dir.z },
        );
        const exclude = playerRuntime.colliderHandle;
        const hit = world.castRay(
          ray,
          maxDistance,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          (collider) => collider.shape?.type !== 2 && collider.handle !== exclude,
        );
        return hit ? hit.timeOfImpact : null;
      },
      mapRaycast: (origin: Vec3, direction: Vec3, maxDistance = 60) => {
        const dir = new THREE.Vector3(...direction).normalize();
        const ray = new rapier.Ray(
          { x: origin[0], y: origin[1], z: origin[2] },
          { x: dir.x, y: dir.y, z: dir.z },
        );
        const exclude = playerRuntime.colliderHandle;
        const hit = world.castRay(
          ray,
          maxDistance,
          true,
          undefined,
          undefined,
          undefined,
          undefined,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (collider: any) => collider.shape?.type !== 2 && collider.handle !== exclude && collider.parent()?.userData?.kind === "building",
        );
        return hit ? hit.timeOfImpact : null;
      },
      navInfo: (x, z) => {
        const idx = navGrid.nearestWalkableIndex(x, z, 5);
        if (idx < 0) return null;
        const c = navGrid.centerOf(idx);
        return { x: c.x, y: navGrid.height[idx], z: c.z, idx };
      },
      dropPlayer: () => {
        usePortalStore.setState({
          teleport: {
            nonce: Date.now(),
            position: [0, -30, 0],
            cameraYaw: cameraRuntime.yaw,
          },
        });
      },
      project: (position) => {
        camera.updateMatrixWorld();
        const v = new THREE.Vector3(position[0], position[1], position[2]).project(camera);
        const x = (v.x * 0.5 + 0.5) * size.width;
        const y = (-v.y * 0.5 + 0.5) * size.height;
        return {
          x,
          y,
          ndcZ: v.z,
          inView: v.z > -1 && v.z < 1 && x >= 0 && x <= size.width && y >= 0 && y <= size.height,
        };
      },
    };

    window.__PORTAL_DEBUG__ = api;
    return () => {
      if (window.__PORTAL_DEBUG__ === api) delete window.__PORTAL_DEBUG__;
    };
  }, [camera, world, rapier, size]);

  return null;
}
