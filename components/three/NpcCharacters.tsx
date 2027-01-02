"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { getCharacter, type CharacterDefinition } from "@/data/assets";
import { npcs, type NpcDefinition } from "@/data/npcs";
import { navGrid, type NavPoint } from "@/lib/navigation";
import { npcRuntime, playerRuntime } from "@/lib/runtime";
import { clamp, dampAngle, dampFactor } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

/* ------------------------------------------------------------------ */
/*  Wandering island NPCs                                              */
/*  • Pathfinding: A* over the sampled nav grid (walls, cliffs, water,  */
/*    house footprints are blocked; doorways and slopes are open).      */
/*  • Movement: waypoint following with separation steering so NPCs     */
/*    don't stack on each other, plus idle pauses at destinations.      */
/*  • Animation: embedded Idle / Walk / Sprint clips; playback speed is */
/*    proportional to the actual movement speed and cross-fades to idle */
/*    whenever the NPC stops.                                          */
/*  • Conversation: freezes movement, faces the player continuously,    */
/*    then resumes exploring when the dialogue closes.                 */
/* ------------------------------------------------------------------ */

const NPC_TALK_RADIUS = 4.8;
const WALK_CADENCE = 2.2;
const RUN_CADENCE = 4.4;

/** Evenly spread NPC spawn points (computed once after the nav grid is ready). */
let spawnSpots: NavPoint[] | null = null;

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function makeRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNameTexture(name: string): THREE.CanvasTexture {
  const width = 512;
  const height = 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  ctx.beginPath();
  ctx.roundRect(8, 12, width - 16, height - 24, 40);
  ctx.fillStyle = "rgba(4, 9, 22, 0.82)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(94, 231, 255, 0.75)";
  ctx.stroke();

  ctx.font = "600 54px 'Sora', 'Segoe UI', sans-serif";
  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, width / 2, height / 2 + 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function findClip(animations: THREE.AnimationClip[], name: string | undefined) {
  if (!name || animations.length === 0) return null;
  const lower = name.toLowerCase();
  return (
    animations.find((clip) => clip.name.toLowerCase() === lower) ??
    animations.find((clip) => clip.name.toLowerCase().includes(lower)) ??
    null
  );
}

interface NpcMemory {
  rng: () => number;
  placed: boolean;
  x: number;
  y: number;
  z: number;
  facing: number;
  targetFacing: number;
  path: NavPoint[] | null;
  pathIndex: number;
  state: "idle" | "walk" | "run";
  wait: number;
  currentSpeed: number;
  wasTalking: boolean;
  stuckTime: number;
  lastX: number;
  lastZ: number;
  /** Consecutive failed path requests (used to recover a stranded NPC). */
  failCount: number;
  weights: { idle: number; walk: number; run: number };
}

function Npc({ definition }: { definition: NpcDefinition }) {
  const character: CharacterDefinition = useMemo(
    () => getCharacter(definition.characterId),
    [definition.characterId],
  );
  const gltf = useGLTF(character.modelUrl);

  const { visual, materials } = useMemo(() => {
    const root = cloneSkeleton(gltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    const scale = character.height / rawHeight;

    const cloned: THREE.Material[] = [];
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
      if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
      material.roughness = 0.7;
      material.metalness = 0.03;
      material.needsUpdate = true;
      mesh.material = material;
      cloned.push(material);
    });

    const wrapper = new THREE.Group();
    wrapper.add(root);
    root.scale.setScalar(scale);
    root.position.y = -bounds.min.y * scale + character.groundOffset;
    return { visual: wrapper, materials: cloned };
  }, [gltf, character]);

  useEffect(
    () => () => {
      materials.forEach((material) => material.dispose());
    },
    [materials],
  );

  const nameTexture = useMemo(() => makeNameTexture(definition.name), [definition.name]);
  useEffect(() => () => nameTexture.dispose(), [nameTexture]);

  const { mixer, actions } = useMemo(() => {
    const names = character.embeddedAnimations ?? { idle: "idle", walk: "walk", run: "sprint" };
    const newMixer = new THREE.AnimationMixer(visual);
    const idleClip = findClip(gltf.animations, names.idle);
    const walkClip = findClip(gltf.animations, names.walk);
    const runClip = findClip(gltf.animations, names.run);
    const make = (clip: THREE.AnimationClip | null) => {
      if (!clip) return null;
      const action = newMixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      action.setEffectiveWeight(0);
      return action;
    };
    const idle = make(idleClip);
    const walk = make(walkClip);
    const run = make(runClip);
    idle?.setEffectiveWeight(1);
    return { mixer: newMixer, actions: { idle, walk, run } };
  }, [visual, gltf, character]);

  // Start the clips on mount and restart them after React StrictMode's dev
  // mount/cleanup cycle (which calls stopAllAction and would freeze the NPC).
  useEffect(() => {
    const idleAction = actions.idle ?? actions.walk ?? actions.run;
    for (const key of ["idle", "walk", "run"] as const) {
      const action = actions[key];
      if (!action) continue;
      action.reset().setEffectiveWeight(key === "idle" || !actions.idle ? 1 : 0).play();
    }
    idleAction?.play();
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, actions]);

  const groupRef = useRef<THREE.Group>(null);
  const memoryRef = useRef<NpcMemory>({
    rng: makeRng(hashSeed(definition.id) || 1),
    placed: false,
    x: 0,
    y: 0,
    z: 0,
    facing: 0,
    targetFacing: 0,
    path: null,
    pathIndex: 0,
    state: "idle",
    wait: 0.4,
    currentSpeed: 0,
    wasTalking: false,
    stuckTime: 0,
    lastX: 0,
    lastZ: 0,
    failCount: 0,
    weights: { idle: 1, walk: 0, run: 0 },
  });

  /** Pick a random roaming target anywhere on the reachable map. */
  const randomPoint = (m: NpcMemory, forceLong = false): NavPoint | null =>
    navGrid.randomWalkablePoint(
      m.rng,
      forceLong ? { x: m.x, z: m.z, minDist: 14 } : undefined,
    );

  const choosePath = (m: NpcMemory, forceLong = false): boolean => {
    if (!navGrid.ready) return false;
    // Try a few targets: some open cells can be cut off by walls / narrow gaps.
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const target = randomPoint(m, forceLong);
      if (!target) continue;
      const path = navGrid.findPath(m.x, m.z, target.x, target.z);
      if (!path || path.length === 0) continue;
      let length = 0;
      let px = m.x;
      let pz = m.z;
      for (const point of path) {
        length += Math.hypot(point.x - px, point.z - pz);
        px = point.x;
        pz = point.z;
      }
      if (length < 1.2) continue;
      m.path = path;
      m.pathIndex = path.length > 1 ? 1 : 0;
      m.state = length > 26 ? "run" : "walk";
      m.stuckTime = 0;
      m.lastX = m.x;
      m.lastZ = m.z;
      return true;
    }
    return false;
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const m = memoryRef.current;
    const store = usePortalStore.getState();
    const talking = store.activeNpcId === definition.id;

    if (!m.placed) {
      if (!navGrid.ready) return;
      // Spread the NPCs evenly over the whole map: one shared, evenly spaced
      // spawn point per NPC (farthest-point sampling over the walkable cells).
      if (!spawnSpots) spawnSpots = navGrid.spreadPoints(npcs.length);
      const npcIndex = Math.max(0, npcs.findIndex((n) => n.id === definition.id));
      const spot = spawnSpots[npcIndex] ?? randomPoint(m) ?? navGrid.randomWalkablePoint(m.rng);
      if (!spot) return;
      m.x = spot.x;
      m.y = navGrid.groundAt(spot.x, spot.z, spot.y) ?? spot.y;
      m.z = spot.z;
      m.placed = true;
      m.wait = 0.3 + m.rng() * 1.5;
      m.facing = m.rng() * Math.PI * 2;
      m.targetFacing = m.facing;
    }

    let moving = false;
    let speed = 0;
    let mode: "idle" | "walk" | "run" = "idle";
    const frozen = store.phase === "loading";

    if (talking) {
      // Face the player continuously while the conversation is open.
      if (!m.wasTalking) m.wasTalking = true;
      m.targetFacing = Math.atan2(playerRuntime.x - m.x, playerRuntime.z - m.z);
      m.state = "idle";
    } else {
      if (m.wasTalking) {
        // Conversation closed: resume exploring after a short beat.
        m.wasTalking = false;
        m.wait = 0.5 + m.rng() * 0.6;
        if (!m.path) choosePath(m, true);
      }

      if (!frozen && store.phase === "playing") {
        if (m.wait > 0) {
          m.wait = Math.max(0, m.wait - delta);
          m.state = "idle";
        } else if (!m.path) {
          if (choosePath(m, true)) {
            m.failCount = 0;
          } else {
            m.failCount += 1;
            if (m.failCount >= 3) {
              // Stranded (e.g. pushed off the nav grid): re-place on solid ground.
              const spot = randomPoint(m) ?? navGrid.randomWalkablePoint(m.rng);
              if (spot) {
                m.x = spot.x;
                m.z = spot.z;
                m.y = navGrid.groundAt(spot.x, spot.z, spot.y) ?? spot.y;
                m.path = null;
                m.stuckTime = 0;
                m.lastX = spot.x;
                m.lastZ = spot.z;
              }
              m.failCount = 0;
            }
            m.wait = 0.6;
            m.state = "idle";
          }
        }

        if (m.path && m.wait <= 0) {
          const waypoint = m.path[m.pathIndex];
          if (!waypoint) {
            m.path = null;
            m.state = "idle";
            m.wait = 1.2 + m.rng() * 3.4;
          } else {
            const dx = waypoint.x - m.x;
            const dz = waypoint.z - m.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 0.34) {
              m.pathIndex += 1;
              if (m.pathIndex >= m.path.length) {
                m.path = null;
                m.state = "idle";
                m.wait = 1.4 + m.rng() * 3.6;
              }
            } else {
              // Separation steering: avoid overlapping other NPCs and the player.
              let pushX = 0;
              let pushZ = 0;
              for (const otherId of Object.keys(npcRuntime.positions)) {
                if (otherId === definition.id) continue;
                const other = npcRuntime.positions[otherId];
                const ox = m.x - other.x;
                const oz = m.z - other.z;
                const od = Math.hypot(ox, oz);
                if (od > 0.001 && od < 1.4) {
                  const weight = ((1.4 - od) / 1.4) * 1.6;
                  pushX += (ox / od) * weight;
                  pushZ += (oz / od) * weight;
                }
              }
              {
                const ox = m.x - playerRuntime.x;
                const oz = m.z - playerRuntime.z;
                const od = Math.hypot(ox, oz);
                if (od > 0.001 && od < 1.0) {
                  const weight = ((1.0 - od) / 1.0) * 1.8;
                  pushX += (ox / od) * weight;
                  pushZ += (oz / od) * weight;
                }
              }

              let dirX = dx / dist + pushX;
              let dirZ = dz / dist + pushZ;
              const dirLen = Math.hypot(dirX, dirZ) || 1;
              dirX /= dirLen;
              dirZ /= dirLen;

              const baseSpeed =
                m.state === "run"
                  ? (definition.runSpeed ?? definition.speed * 1.9)
                  : definition.speed;
              const crowd = Math.min(1, Math.hypot(pushX, pushZ));
              speed = baseSpeed * (1 - crowd * 0.45);
              const step = Math.min(dist, speed * delta);

              // Validate every movement step against the sampled nav grid and
              // the real collision surface. This keeps NPCs on solid ground:
              // they never cut across gaps/walls or float after a cliff edge.
              const tryMove = (mx: number, mz: number): boolean => {
                const nx = m.x + mx;
                const nz = m.z + mz;
                const fromIdx = navGrid.walkableCellAt(m.x, m.z);
                const toIdx = navGrid.walkableCellAt(nx, nz);
                if (fromIdx < 0 || toIdx < 0) return false;
                if (fromIdx !== toIdx && !navGrid.stepOpen(fromIdx, toIdx)) return false;
                const groundY = navGrid.groundAt(nx, nz, m.y);
                if (groundY === null) return false;
                if (Math.abs(groundY - navGrid.height[toIdx]) > 2.0) return false;
                if (groundY > m.y + 1.05 || groundY < m.y - 1.8) return false;
                m.x = nx;
                m.z = nz;
                m.y = groundY;
                return true;
              };

              const baseDirX = dx / dist;
              const baseDirZ = dz / dist;
              const attempts: [number, number][] = [
                [dirX, dirZ],
                [baseDirX, baseDirZ],
                [baseDirX, 0],
                [0, baseDirZ],
              ];
              let moved = false;
              let usedDirX = baseDirX;
              let usedDirZ = baseDirZ;
              for (const [ax, az] of attempts) {
                const len = Math.hypot(ax, az);
                if (len < 0.001) continue;
                if (tryMove((ax / len) * step, (az / len) * step)) {
                  moved = true;
                  usedDirX = ax / len;
                  usedDirZ = az / len;
                  break;
                }
              }
              if (moved) {
                m.targetFacing = Math.atan2(usedDirX, usedDirZ);
                moving = true;
                mode = m.state === "run" ? "run" : "walk";
                m.currentSpeed = speed;
              }

              // Stuck detection → repath.
              const movedDist = Math.hypot(m.x - m.lastX, m.z - m.lastZ);
              if (!moved || movedDist < speed * delta * 0.25) {
                m.stuckTime += delta;
                if (m.stuckTime > 1.1) {
                  m.path = null;
                  m.stuckTime = 0;
                  m.wait = 0.25;
                }
              } else {
                m.stuckTime = 0;
                m.lastX = m.x;
                m.lastZ = m.z;
              }
            }
          }
        }
      }
    }
    if (!moving) m.currentSpeed = 0;

    // Smooth facing (fast turn in conversation for eye contact).
    m.facing = dampAngle(m.facing, m.targetFacing, talking ? 12 : 9, delta);

    const group = groupRef.current;
    if (group) {
      group.visible = true;
      group.position.set(m.x, m.y, m.z);
      group.rotation.y = m.facing + character.modelYawOffset;
    }

    // Animation weights: idle / walk / run cross-fade with movement.
    const target = {
      idle: mode === "idle" ? 1 : 0,
      walk: mode === "walk" ? 1 : 0,
      run: mode === "run" ? 1 : 0,
    };
    const k = dampFactor(11, delta);
    m.weights.idle += (target.idle - m.weights.idle) * k;
    m.weights.walk += (target.walk - m.weights.walk) * k;
    m.weights.run += (target.run - m.weights.run) * k;
    actions.idle?.setEffectiveWeight(clamp(m.weights.idle, 0, 1));
    actions.walk?.setEffectiveWeight(clamp(m.weights.walk, 0, 1));
    actions.run?.setEffectiveWeight(clamp(m.weights.run, 0, 1));
    // Cadence follows actual ground speed so feet do not slide.
    if (actions.walk) {
      actions.walk.setEffectiveTimeScale(clamp(m.currentSpeed / WALK_CADENCE, 0.6, 1.5));
    }
    if (actions.run) {
      actions.run.setEffectiveTimeScale(clamp(m.currentSpeed / RUN_CADENCE, 0.7, 1.4));
    }
    mixer.update(delta);

    npcRuntime.positions[definition.id] = {
      x: m.x,
      y: m.y,
      z: m.z,
      facing: m.facing,
      state: talking ? "talk" : mode,
      wait: m.wait,
      pathLen: m.path ? m.path.length : 0,
      pathIndex: m.pathIndex,
    };
  });

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={visual} />
      <sprite
        position={[0, character.height + 0.55, 0]}
        scale={[2.2, 0.55, 1]}
        renderOrder={6}
      >
        <spriteMaterial
          map={nameTexture}
          transparent
          depthWrite={false}
          toneMapped={false}
          fog={false}
        />
      </sprite>
    </group>
  );
}

export function NpcCharacters() {
  const timerRef = useRef(0);

  useFrame((_, rawDelta) => {
    timerRef.current += Math.min(rawDelta, 0.05);
    if (timerRef.current < 0.1) return;
    timerRef.current = 0;
    const store = usePortalStore.getState();
    if (store.phase !== "playing") {
      if (store.nearestNpcId !== null) store.setNearestNpc(null);
      return;
    }

    let nearestId: string | null = null;
    let best = NPC_TALK_RADIUS;
    for (const npc of npcs) {
      const pos = npcRuntime.positions[npc.id];
      if (!pos) continue;
      const dx = playerRuntime.x - pos.x;
      const dz = playerRuntime.z - pos.z;
      const dy = Math.abs(playerRuntime.y - pos.y);
      const dist = Math.hypot(dx, dz);
      if (dist <= best && dy < 3.2) {
        best = dist;
        nearestId = npc.id;
      }
    }
    store.setNearestNpc(nearestId);
  });

  return (
    <>
      {npcs.map((npc) => (
        <Npc key={npc.id} definition={npc} />
      ))}
    </>
  );
}
