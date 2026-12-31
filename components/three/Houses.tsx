"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { FURNITURE, FURNITURE_SCALE, getPet, type PetDefinition } from "@/data/assets";
import { HOUSES, type HouseDef, type HousePetDef, type RoomDef } from "@/data/houses";
import { FLOOR_TOP, buildWallSegments, generateFurnitureLayout, type FurniturePlacement } from "@/lib/houseLayout";
import { petRuntime } from "@/lib/runtime";
import { clamp, dampAngle, dampFactor } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Accessible houses                                                  */
/*  Floors, walls (with door openings), roofs, parapets and furniture  */
/*  are all fixed Rapier cuboid colliders, so the player can walk in,  */
/*  move between rooms, stand on furniture and land on the rooftop.    */
/* ------------------------------------------------------------------ */

const WALL_COLOR = "#ded3bd";
const PARTITION_COLOR = "#cfc2a9";
const FLOOR_COLOR = "#8a6a4a";
const ROOF_COLOR = "#46566b";
const TRIM_COLOR = "#4a3324";

function HouseShell({ house, walls }: { house: HouseDef; walls: ReturnType<typeof buildWallSegments> }) {
  const roofTop = house.wallHeight + 0.24;
  const parapetH = 0.32;
  const parapetT = 0.16;
  const W = house.width;
  const D = house.depth;

  const parapets: { pos: [number, number, number]; half: [number, number, number] }[] = [
    { pos: [0, roofTop + parapetH / 2, -D / 2 - 0.07], half: [W / 2 + 0.15, parapetH / 2, parapetT / 2] },
    { pos: [0, roofTop + parapetH / 2, D / 2 + 0.07], half: [W / 2 + 0.15, parapetH / 2, parapetT / 2] },
    { pos: [-W / 2 - 0.07, roofTop + parapetH / 2, 0], half: [parapetT / 2, parapetH / 2, D / 2 + 0.15] },
    { pos: [W / 2 + 0.07, roofTop + parapetH / 2, 0], half: [parapetT / 2, parapetH / 2, D / 2 + 0.15] },
  ];

  return (
    <>
      {/* floor slab (top sits 5 cm above the terrain so grass never pokes through) */}
      <mesh position={[0, -0.075, 0]} receiveShadow>
        <boxGeometry args={[W, 0.25, D]} />
        <meshStandardMaterial color={FLOOR_COLOR} roughness={0.85} />
      </mesh>
      {/* foundation skirt */}
      <mesh position={[0, -0.55, 0]}>
        <boxGeometry args={[W + 0.2, 0.7, D + 0.2]} />
        <meshStandardMaterial color="#8d8778" roughness={1} />
      </mesh>
      {/* roof slab (top at local y = roofTop) */}
      <mesh position={[0, house.wallHeight + 0.12, 0]} castShadow receiveShadow>
        <boxGeometry args={[W + 0.3, 0.24, D + 0.3]} />
        <meshStandardMaterial color={ROOF_COLOR} roughness={0.9} />
      </mesh>
      {/* parapets */}
      {parapets.map((p, i) => (
        <mesh key={i} position={p.pos} castShadow receiveShadow>
          <boxGeometry args={[p.half[0] * 2, p.half[1] * 2, p.half[2] * 2]} />
          <meshStandardMaterial color="#586a80" roughness={0.9} />
        </mesh>
      ))}
      {/* wall segments */}
      {walls.map((seg, i) => (
        <mesh key={i} position={seg.center} castShadow receiveShadow>
          <boxGeometry args={[seg.half[0] * 2, seg.half[1] * 2, seg.half[2] * 2]} />
          <meshStandardMaterial color={seg.interior ? PARTITION_COLOR : WALL_COLOR} roughness={0.92} />
        </mesh>
      ))}
      {/* door frame trim (main entrance) */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[
            house.door.x + side * (house.door.width / 2 + 0.05),
            house.door.height / 2,
            D / 2 + 0.02,
          ]}
        >
          <boxGeometry args={[0.14, house.door.height, 0.32]} />
          <meshStandardMaterial color={TRIM_COLOR} roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[house.door.x, house.door.height + 0.07, D / 2 + 0.02]}>
        <boxGeometry args={[house.door.width + 0.24, 0.16, 0.32]} />
        <meshStandardMaterial color={TRIM_COLOR} roughness={0.8} />
      </mesh>
      {/* warm windows on the side walls */}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * (W / 2 + 0.02), 1.55, -D / 4]}>
          <boxGeometry args={[0.07, 1.0, 1.1]} />
          <meshStandardMaterial color="#ffe7b3" emissive="#ffca7a" emissiveIntensity={0.9} roughness={0.4} />
        </mesh>
      ))}
      {/* ceiling lamp + warm interior light */}
      <mesh position={[0, house.wallHeight - 0.08, 0]}>
        <boxGeometry args={[0.7, 0.08, 0.7]} />
        <meshStandardMaterial color="#fff3d6" emissive="#ffd9a0" emissiveIntensity={1.6} />
      </mesh>
      <pointLight
        position={[0, house.wallHeight - 0.5, 0]}
        color="#ffddb0"
        intensity={12}
        distance={14}
        decay={1.7}
      />
    </>
  );
}

function FurniturePiece({ placement, assetId }: { placement: FurniturePlacement; assetId: string }) {
  const asset = FURNITURE[assetId];
  const gltf = useGLTF(asset.modelUrl);
  const { scene, offsetY } = useMemo(() => {
    const root = cloneSkeleton(gltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = !asset.id.startsWith("rug");
      mesh.receiveShadow = true;
      const materials = (
        Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      ) as THREE.MeshStandardMaterial[];
      for (const material of materials) {
        material.roughness = Math.min(1, (material.roughness ?? 0.8) * 0.95 + 0.1);
        material.envMapIntensity = 0.7;
      }
    });
    const wrapper = new THREE.Group();
    wrapper.add(root);
    root.scale.setScalar(placement.scale);
    return { scene: wrapper, offsetY: -bounds.min.y * placement.scale };
  }, [gltf, placement.scale, asset.slot]);

  return (
    <primitive
      object={scene}
      position={[placement.x, placement.y + offsetY, placement.z]}
      rotation={[0, placement.yaw, 0]}
    />
  );
}

/* ------------------------------- pets ----------------------------- */

function Pet({
  house,
  petDef,
  room,
  furniture,
}: {
  house: HouseDef;
  petDef: HousePetDef;
  room: RoomDef;
  furniture: FurniturePlacement[];
}) {
  const asset: PetDefinition | undefined = getPet(petDef.petId);
  const gltf = useGLTF(asset?.modelUrl ?? "/models/pets/animal-cat.glb");
  const model = useMemo(() => {
    if (!asset) return null;
    const root = cloneSkeleton(gltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    const scale = asset.height / rawHeight;
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
    });
    const wrapper = new THREE.Group();
    wrapper.add(root);
    root.scale.setScalar(scale);
    root.position.y = -bounds.min.y * scale;
    return wrapper;
  }, [gltf, asset]);

  const { mixer, actions } = useMemo(() => {
    const newMixer = new THREE.AnimationMixer(model ?? new THREE.Group());
    const find = (name: string) =>
      gltf.animations.find((clip) => clip.name.toLowerCase() === name) ??
      gltf.animations.find((clip) => clip.name.toLowerCase().includes(name)) ??
      null;
    const make = (name: string) => {
      const clip = find(name);
      if (!clip) return null;
      const action = newMixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      action.setEffectiveWeight(0);
      return action;
    };
    const idle = make("idle");
    const walk = make("walk");
    const run = make("run");
    idle?.setEffectiveWeight(1);
    return { mixer: newMixer, actions: { idle, walk, run } };
  }, [model, gltf]);

  // Restart clips on mount / after React StrictMode's dev cleanup cycle.
  useEffect(() => {
    for (const key of ["idle", "walk", "run"] as const) {
      const action = actions[key];
      if (!action) continue;
      action.reset().setEffectiveWeight(key === "idle" ? 1 : 0).play();
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, actions]);

  const solidRects = useMemo(
    () =>
      furniture
        .filter((p) => p.solid && p.roomId === room.id)
        .map((p) => ({
          x0: p.x - p.halfX - 0.28,
          x1: p.x + p.halfX + 0.28,
          z0: p.z - p.halfZ - 0.28,
          z1: p.z + p.halfZ + 0.28,
        })),
    [furniture, room.id],
  );

  const groupRef = useRef<THREE.Group>(null);
  const memoryRef = useRef({
    seed: petDef.seed,
    placed: false,
    x: 0,
    z: 0,
    tx: 0,
    tz: 0,
    wait: 0.5,
    facing: 0,
    targetFacing: 0,
    moving: false,
    blend: 0,
  });

  const rng = () => {
    const m = memoryRef.current;
    m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0;
    return m.seed / 4294967296;
  };

  const pickTarget = (): boolean => {
    const m = memoryRef.current;
    const [x0, z0, x1, z1] = room.bounds;
    const margin = 0.45;
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const x = x0 + margin + rng() * Math.max(0.1, x1 - x0 - margin * 2);
      const z = z0 + margin + rng() * Math.max(0.1, z1 - z0 - margin * 2);
      if (solidRects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
      m.tx = x;
      m.tz = z;
      return true;
    }
    return false;
  };

  useFrame((_, rawDelta) => {
    if (!asset || !groupRef.current) return;
    const delta = Math.min(rawDelta, 0.05);
    const m = memoryRef.current;

    if (!m.placed) {
      const [x0, z0, x1, z1] = room.bounds;
      for (let attempt = 0; attempt < 32; attempt += 1) {
        const x = x0 + 0.6 + rng() * Math.max(0.1, x1 - x0 - 1.2);
        const z = z0 + 0.6 + rng() * Math.max(0.1, z1 - z0 - 1.2);
        if (solidRects.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) continue;
        m.x = x;
        m.z = z;
        m.placed = true;
        break;
      }
      if (!m.placed) {
        m.x = (x0 + x1) / 2;
        m.z = (z0 + z1) / 2;
        m.placed = true;
      }
      pickTarget();
    }

    let moving = false;
    if (m.wait > 0) {
      m.wait = Math.max(0, m.wait - delta);
    } else {
      const dx = m.tx - m.x;
      const dz = m.tz - m.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) {
        if (pickTarget()) m.wait = 1.6 + rng() * 4.2;
        else m.wait = 0.8;
      } else {
        const speed = asset.walkSpeed * 0.55;
        const step = Math.min(dist, speed * delta);
        const nx = m.x + (dx / dist) * step;
        const nz = m.z + (dz / dist) * step;
        const blocked = solidRects.some(
          (r) => nx > r.x0 && nx < r.x1 && nz > r.z0 && nz < r.z1,
        );
        const [x0, z0, x1, z1] = room.bounds;
        const outside = nx < x0 + 0.3 || nx > x1 - 0.3 || nz < z0 + 0.3 || nz > z1 - 0.3;
        if (blocked || outside) {
          pickTarget();
          m.wait = 0.3;
        } else {
          m.x = nx;
          m.z = nz;
          m.targetFacing = Math.atan2(dx, dz);
          moving = true;
        }
      }
    }

    m.facing = dampAngle(m.facing, m.targetFacing, 8, delta);
    m.blend += ((moving ? 1 : 0) - m.blend) * dampFactor(10, delta);

    const group = groupRef.current;
    group.position.set(m.x, FLOOR_TOP, m.z);
    group.rotation.y = m.facing;
    petRuntime.positions[`${house.id}-${petDef.petId}`] = {
      x: m.x,
      y: FLOOR_TOP,
      z: m.z,
      houseId: house.id,
      roomId: room.id,
      facing: m.facing,
    };

    actions.idle?.setEffectiveWeight(clamp(1 - m.blend, 0, 1));
    actions.walk?.setEffectiveWeight(clamp(m.blend, 0, 1));
    const walkScale = clamp((asset.walkSpeed * 0.55) / 1.1, 0.7, 1.3);
    actions.walk?.setEffectiveTimeScale(walkScale);
    mixer.update(delta);
  });

  if (!model || !asset) return null;

  return (
    <group ref={groupRef} visible={false}>
      <primitive object={model} />
    </group>
  );
}

/* ------------------------------ house ----------------------------- */

function House({ house }: { house: HouseDef }) {
  const walls = useMemo(() => buildWallSegments(house), [house]);
  const furniture = useMemo(() => generateFurnitureLayout(house), [house]);
  const roofTop = house.wallHeight + 0.24;
  const W = house.width;
  const D = house.depth;
  const parapetH = 0.32;
  const parapetT = 0.16;

  const roomById = useMemo(
    () => Object.fromEntries(house.rooms.map((room) => [room.id, room])),
    [house],
  );

  return (
    <RigidBody
      type="fixed"
      colliders={false}
      position={house.position}
      rotation={[0, house.yaw, 0]}
      name={`house-${house.id}`}
    >
      {/* floor (top at local y = 0.05, matching the visual slab) */}
      <CuboidCollider args={[W / 2, 0.125, D / 2]} position={[0, -0.075, 0]} friction={1} />
      {/* roof */}
      <CuboidCollider args={[W / 2 + 0.15, 0.12, D / 2 + 0.15]} position={[0, house.wallHeight + 0.12, 0]} friction={1} />
      {/* parapets */}
      <CuboidCollider args={[W / 2 + 0.15, parapetH / 2, parapetT / 2]} position={[0, roofTop + parapetH / 2, -D / 2 - 0.07]} />
      <CuboidCollider args={[W / 2 + 0.15, parapetH / 2, parapetT / 2]} position={[0, roofTop + parapetH / 2, D / 2 + 0.07]} />
      <CuboidCollider args={[parapetT / 2, parapetH / 2, D / 2 + 0.15]} position={[-W / 2 - 0.07, roofTop + parapetH / 2, 0]} />
      <CuboidCollider args={[parapetT / 2, parapetH / 2, D / 2 + 0.15]} position={[W / 2 + 0.07, roofTop + parapetH / 2, 0]} />
      {/* walls */}
      {walls.map((seg, i) => (
        <CuboidCollider
          key={`wall-${i}`}
          args={[seg.half[0], seg.half[1], seg.half[2]]}
          position={seg.center}
          friction={1}
        />
      ))}
      {/* furniture colliders */}
      {furniture
        .filter((p) => p.solid && p.height > 0.12)
        .map((p) => (
          <CuboidCollider
            key={`furn-${p.key}`}
            args={[p.halfX * 0.96, p.height / 2, p.halfZ * 0.96]}
            position={[p.x, p.y + p.height / 2, p.z]}
            friction={1}
          />
        ))}

      <group position={[0, 0, 0]} rotation={[0, 0, 0]}>
        <HouseShell house={house} walls={walls} />
        {furniture.map((placement) => (
          <FurniturePiece key={placement.key} placement={placement} assetId={placement.assetId} />
        ))}
        {house.pets.map((petDef) => {
          const room = roomById[petDef.roomId];
          if (!room) return null;
          return (
            <Pet
              key={`${house.id}-${petDef.petId}`}
              house={house}
              petDef={petDef}
              room={room}
              furniture={furniture}
            />
          );
        })}
        {/* rooftop detail: a small potted plant and lantern near the back edge */}
        <mesh position={[W / 2 - 0.7, roofTop + 0.02, -D / 2 + 0.7]} castShadow>
          <cylinderGeometry args={[0.14, 0.11, 0.4, 8]} />
          <meshStandardMaterial color="#8b5e3c" roughness={0.9} />
        </mesh>
        <mesh position={[W / 2 - 0.7, roofTop + 0.45, -D / 2 + 0.7]} castShadow>
          <sphereGeometry args={[0.28, 10, 8]} />
          <meshStandardMaterial color="#3f7d4a" roughness={0.9} />
        </mesh>
      </group>
    </RigidBody>
  );
}

export function Houses() {
  return (
    <>
      {HOUSES.map((house) => (
        <House key={house.id} house={house} />
      ))}
    </>
  );
}

