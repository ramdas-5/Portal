"use client";

import { useGLTF, useTexture } from "@react-three/drei";
import { useFrame, useLoader } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { npcs, type NpcDefinition } from "@/data/npcs";
import { WORLD, characterModels, characterSkins } from "@/data/world";
import { npcRuntime, playerRuntime } from "@/lib/runtime";
import { clamp, dampAngle } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

/* ------------------------------------------------------------------ */
/*  Wandering island NPCs                                              */
/*  Each NPC reuses a Kenney character + outfit + Idle/Walk clips and  */
/*  roams randomly over the whole map, staying on valid ground.        */
/* ------------------------------------------------------------------ */

const NPC_HEIGHT = WORLD.character.height;
const NPC_TALK_RADIUS = 5.0;
const ANIM_URLS = [WORLD.character.animations.idle, WORLD.character.animations.walk] as const;

/** Roam area (XZ): the whole island, with a small margin from the respawn edge. */
const ROAM = {
  minX: WORLD.respawnBounds.minX + 4,
  maxX: WORLD.respawnBounds.maxX - 4,
  minZ: WORLD.respawnBounds.minZ + 4,
  maxZ: WORLD.respawnBounds.maxZ - 4,
};
/** Ground ray starts high above the island and must land inside this height range. */
const GROUND_RAY_START_Y = 70;
const GROUND_RAY_MAX = 140;
const GROUND_MIN_Y = -12;
const GROUND_MAX_Y = 32;
/** Largest height change an NPC can take in one step before it turns back. */
const MAX_STEP_HEIGHT = 2.2;

type RapierWorld = ReturnType<typeof useRapier>["world"];
type RapierApi = ReturnType<typeof useRapier>["rapier"];

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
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

/** Returns the ground Y under (x, z), or null when there is no valid ground there. */
function groundYAt(world: RapierWorld, rapier: RapierApi, x: number, z: number): number | null {
  const ray = new rapier.Ray(
    { x, y: GROUND_RAY_START_Y, z },
    { x: 0, y: -1, z: 0 },
  );
  const exclude = playerRuntime.colliderHandle;
  const hit = world.castRay(
    ray,
    GROUND_RAY_MAX,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    (collider) => collider.handle !== exclude,
  );
  if (!hit) return null;
  const y = GROUND_RAY_START_Y - hit.timeOfImpact;
  if (y < GROUND_MIN_Y || y > GROUND_MAX_Y) return null;
  return y;
}

function Npc({ definition }: { definition: NpcDefinition }) {
  const { world, rapier } = useRapier();
  const modelOption =
    characterModels.find((option) => option.id === definition.model) ?? characterModels[0];
  const skinOption =
    characterSkins.find((option) => option.id === definition.skin) ?? characterSkins[0];
  const gltf = useGLTF(modelOption.url);
  const skinTexture = useTexture(skinOption.url);
  const animationGltfs = useLoader(GLTFLoader, ANIM_URLS as unknown as string[]) as GLTF[];

  const { visual, materials } = useMemo(() => {
    const root = cloneSkeleton(gltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    const scale = NPC_HEIGHT / rawHeight;

    skinTexture.colorSpace = THREE.SRGBColorSpace;
    skinTexture.anisotropy = 4;
    skinTexture.needsUpdate = true;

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
      material.map = skinTexture;
      material.color.set("#ffffff");
      material.roughness = 0.65;
      material.metalness = 0.04;
      material.needsUpdate = true;
      mesh.material = material;
      cloned.push(material);
    });

    const wrapper = new THREE.Group();
    wrapper.add(root);
    root.scale.setScalar(scale);
    root.position.y = -bounds.min.y * scale;
    return { visual: wrapper, materials: cloned };
  }, [gltf, skinTexture]);

  useEffect(
    () => () => {
      materials.forEach((material) => material.dispose());
    },
    [materials],
  );

  const nameTexture = useMemo(() => makeNameTexture(definition.name), [definition.name]);
  useEffect(() => () => nameTexture.dispose(), [nameTexture]);

  const { mixer, actions } = useMemo(() => {
    const pick = (entry: GLTF | undefined): THREE.AnimationClip | null => {
      if (!entry || entry.animations.length === 0) return null;
      return entry.animations.reduce((longest, clip) =>
        clip.duration > longest.duration ? clip : longest,
      );
    };
    const newMixer = new THREE.AnimationMixer(visual);
    const idleClip = pick(animationGltfs[0]);
    const walkClip = pick(animationGltfs[1]);
    const idle = idleClip ? newMixer.clipAction(idleClip) : null;
    const walk = walkClip ? newMixer.clipAction(walkClip) : null;
    idle?.setLoop(THREE.LoopRepeat, Infinity).play();
    walk?.setLoop(THREE.LoopRepeat, Infinity);
    if (walk) {
      walk.play();
      walk.setEffectiveWeight(0);
    }
    return { mixer: newMixer, actions: { idle, walk } };
  }, [visual, animationGltfs]);

  useEffect(
    () => () => {
      mixer.stopAllAction();
    },
    [mixer],
  );

  const groupRef = useRef<THREE.Group>(null);
  const memoryRef = useRef({
    seed: hashSeed(definition.id) || 1,
    placed: false,
    x: 0,
    y: 0,
    z: 0,
    targetX: 0,
    targetZ: 0,
    wait: 0.4 + (hashSeed(definition.id) % 100) / 60,
    facing: 0,
    targetFacing: 0,
    blend: 0,
  });

  /** Deterministic LCG so the walk pattern is stable between renders. */
  const random = (memory: typeof memoryRef.current) => {
    memory.seed = (Math.imul(memory.seed, 1664525) + 1013904223) >>> 0;
    return memory.seed / 4294967296;
  };

  /** Pick a random valid ground point anywhere on the map as the next target. */
  const chooseTarget = (memory: typeof memoryRef.current) => {
    for (let attempt = 0; attempt < 32; attempt += 1) {
      const x = ROAM.minX + random(memory) * (ROAM.maxX - ROAM.minX);
      const z = ROAM.minZ + random(memory) * (ROAM.maxZ - ROAM.minZ);
      const y = groundYAt(world, rapier, x, z);
      if (y === null) continue;
      memory.targetX = x;
      memory.targetZ = z;
      return true;
    }
    return false;
  };

  /** Find a random valid ground point on the map and place the NPC there. */
  const placeRandom = (memory: typeof memoryRef.current) => {
    for (let attempt = 0; attempt < 48; attempt += 1) {
      const x = ROAM.minX + random(memory) * (ROAM.maxX - ROAM.minX);
      const z = ROAM.minZ + random(memory) * (ROAM.maxZ - ROAM.minZ);
      const y = groundYAt(world, rapier, x, z);
      if (y === null) continue;
      memory.x = x;
      memory.y = y;
      memory.z = z;
      memory.targetX = x;
      memory.targetZ = z;
      memory.placed = true;
      return true;
    }
    return false;
  };

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const m = memoryRef.current;

    if (!m.placed) {
      if (!placeRandom(m)) return;
      chooseTarget(m);
    }

    let moving = false;

    if (m.wait > 0) {
      m.wait = Math.max(0, m.wait - delta);
    } else {
      const dx = m.targetX - m.x;
      const dz = m.targetZ - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.2) {
        if (chooseTarget(m)) {
          m.wait = 0.8 + ((m.seed % 1000) / 1000) * 2.2;
        } else {
          m.wait = 0.5;
        }
      } else {
        const step = Math.min(dist, definition.speed * delta);
        const nextX = m.x + (dx / dist) * step;
        const nextZ = m.z + (dz / dist) * step;
        const groundY = groundYAt(world, rapier, nextX, nextZ);
        if (groundY === null || Math.abs(groundY - m.y) > MAX_STEP_HEIGHT) {
          // Cliff, wall or gap ahead: turn around and pick a new random spot.
          if (!chooseTarget(m)) m.wait = 0.5;
        } else {
          moving = true;
          m.x = nextX;
          m.z = nextZ;
          m.y += (groundY - m.y) * clamp(delta * 12, 0, 1);
          m.targetFacing = Math.atan2(dx, dz);
        }
      }
    }

    m.facing = dampAngle(m.facing, m.targetFacing, 8, delta);
    m.blend += ((moving ? 1 : 0) - m.blend) * (1 - Math.exp(-10 * delta));

    const group = groupRef.current;
    if (group) {
      group.visible = true;
      group.position.set(m.x, m.y, m.z);
      group.rotation.y = m.facing + WORLD.character.modelYawOffset;
    }

    const walkAction = actions.walk;
    const idleAction = actions.idle;
    if (walkAction) walkAction.setEffectiveWeight(clamp(m.blend, 0, 1));
    if (idleAction) idleAction.setEffectiveWeight(clamp(1 - m.blend, 0, 1));
    walkAction?.setEffectiveTimeScale(clamp(definition.speed / 2.2, 0.75, 1.15));
    mixer.update(delta);

    npcRuntime.positions[definition.id] = {
      x: m.x,
      y: m.y,
      z: m.z,
    };
  });

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={visual} />
      <sprite position={[0, NPC_HEIGHT + 0.85, 0]} scale={[2.8, 0.7, 1]} renderOrder={6}>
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
      if (dist <= best && dy < 4.5) {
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
