"use client";

import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { CuboidCollider, RigidBody } from "@react-three/rapier";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { FURNITURE, getPet, type PetDefinition } from "@/data/assets";
import { HOUSES, type HouseDef, type HousePetDef, type RoomDef } from "@/data/houses";
import {
  FLOOR_TOP,
  buildWallSegments,
  generateFurnitureLayout,
  type FurniturePlacement,
} from "@/lib/houseLayout";
import { petRuntime } from "@/lib/runtime";
import { clamp, dampAngle, dampFactor } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/*  Accessible real houses                                             */
/*  These are the four buildings already in skyloft.glb. We never add  */
/*  exterior shells or roofs: only the interior floor overlay, warm    */
/*  lighting, furniture, pets and (for the carved Plaza Cottage) the   */
/*  interior wall/ceiling lining are generated.                        */
/* ------------------------------------------------------------------ */

const WALL_COLOR = "#e6d7b9";
const CEILING_COLOR = "#f3ead8";
const FLOOR_COLOR = "#8a6a4a";
const TRIM_COLOR = "#4a3324";
const BEAM_COLOR = "#5a3c28";

function InteriorDetails({ house, walls }: { house: HouseDef; walls: ReturnType<typeof buildWallSegments> }) {
  const floorRects = [house.floorBounds, ...(house.floorPatches ?? [])];
  const room = house.rooms[0];
  const roomCx = room ? (room.bounds[0] + room.bounds[2]) / 2 : 0;
  const roomCz = room ? (room.bounds[1] + room.bounds[3]) / 2 : 0;

  const ceilingY = house.ceilingHeight;
  const hangY = Math.min(ceilingY - 0.35, 2.75);
  const cordLength = Math.max(0.12, ceilingY - hangY);
  const frame = house.door.frame;
  const W = house.width;
  const D = house.depth;

  return (
    <>
      {/* flat interior floor overlays (also bridge gaps in the real rooms) */}
      {floorRects.map(([fx0, fz0, fx1, fz1], index) => (
        <mesh
          key={`floor-${index}`}
          position={[(fx0 + fx1) / 2, FLOOR_TOP - 0.02, (fz0 + fz1) / 2]}
          receiveShadow
        >
          <boxGeometry args={[fx1 - fx0, 0.04, fz1 - fz0]} />
          <meshStandardMaterial color={FLOOR_COLOR} roughness={0.86} />
        </mesh>
      ))}

      {!house.existingInterior && (
        <>

          {/* interior wall lining for the carved Plaza Cottage */}
          {walls.map((seg, i) => (
            <mesh key={`wall-${i}`} position={seg.center} castShadow receiveShadow>
              <boxGeometry args={[seg.half[0] * 2, seg.half[1] * 2, seg.half[2] * 2]} />
              <meshStandardMaterial color={WALL_COLOR} roughness={0.93} />
            </mesh>
          ))}
          {/* ceiling slab & timber beams; the slab stops short of the facade */}
          <mesh position={[0, house.wallHeight + 0.05, -0.04]} receiveShadow>
            <boxGeometry args={[W, 0.1, D - 0.08]} />
            <meshStandardMaterial color={CEILING_COLOR} roughness={0.94} />
          </mesh>
          {[-0.85, 0.05, 0.95].map((z) => (
            <mesh key={`beam-${z}`} position={[0, house.wallHeight - 0.02, z]} castShadow>
              <boxGeometry args={[W - 0.22, 0.12, 0.14]} />
              <meshStandardMaterial color={BEAM_COLOR} roughness={0.9} />
            </mesh>
          ))}
        </>
      )}

      {/* timber door reveal around each carved entrance */}
      {frame &&
        [-1, 1].map((side) => (
          <mesh
            key={`post-${side}`}
            position={[
              house.door.x + side * (house.door.width / 2 + 0.07),
              FLOOR_TOP + house.door.height / 2,
              (frame.back + frame.front) / 2,
            ]}
            castShadow
          >
            <boxGeometry args={[0.14, house.door.height, frame.front - frame.back]} />
            <meshStandardMaterial color={TRIM_COLOR} roughness={0.82} />
          </mesh>
        ))}
      {frame && (
        <mesh
          position={[
            house.door.x,
            FLOOR_TOP + house.door.height + 0.08,
            (frame.back + frame.front) / 2,
          ]}
          castShadow
        >
          <boxGeometry args={[house.door.width + 0.28, 0.16, frame.front - frame.back]} />
          <meshStandardMaterial color={TRIM_COLOR} roughness={0.82} />
        </mesh>
      )}

      {/* pendant lamp + warm light */}
      <mesh position={[roomCx, hangY + cordLength / 2, roomCz]}>
        <cylinderGeometry args={[0.012, 0.012, cordLength, 6]} />
        <meshStandardMaterial color="#2c2118" roughness={0.8} />
      </mesh>
      <mesh position={[roomCx, hangY, roomCz]}>
        <cylinderGeometry args={[0.09, 0.2, 0.18, 12]} />
        <meshStandardMaterial color="#f7e3b5" emissive="#ffca7a" emissiveIntensity={1.2} roughness={0.5} />
      </mesh>
      <mesh position={[roomCx, hangY - 0.11, roomCz]}>
        <sphereGeometry args={[0.075, 10, 8]} />
        <meshStandardMaterial color="#fff4d8" emissive="#ffd9a0" emissiveIntensity={2.2} />
      </mesh>
      <pointLight
        position={[roomCx, hangY - 0.22, roomCz]}
        color="#ffd8a8"
        intensity={9}
        distance={11}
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
  }, [gltf, placement.scale, asset.id]);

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
    <group ref={groupRef}>
      <primitive object={model} />
    </group>
  );
}

/* ------------------------------ house ----------------------------- */

function House({ house }: { house: HouseDef }) {
  const walls = useMemo(() => buildWallSegments(house), [house]);
  const furniture = useMemo(() => generateFurnitureLayout(house), [house]);
  const W = house.width;
  const D = house.depth;
  const floorRects = [house.floorBounds, ...(house.floorPatches ?? [])];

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
      {/* flat floor colliders (top at local y = FLOOR_TOP) */}
      {floorRects.map(([fx0, fz0, fx1, fz1], index) => (
        <CuboidCollider
          key={`floor-${index}`}
          args={[(fx1 - fx0) / 2, 0.02, (fz1 - fz0) / 2]}
          position={[(fx0 + fx1) / 2, FLOOR_TOP - 0.02, (fz0 + fz1) / 2]}
          friction={1}
        />
      ))}
      {house.floorCatch && (
        <CuboidCollider
          args={[
            (house.floorCatch[2] - house.floorCatch[0]) / 2,
            0.02,
            (house.floorCatch[3] - house.floorCatch[1]) / 2,
          ]}
          position={[
            (house.floorCatch[0] + house.floorCatch[2]) / 2,
            FLOOR_TOP - 0.02,
            (house.floorCatch[1] + house.floorCatch[3]) / 2,
          ]}
          friction={1}
        />
      )}
      {!house.existingInterior && (
        <>
          {/* interior wall colliders */}
          {walls.map((seg, i) => (
            <CuboidCollider
              key={`wall-${i}`}
              args={[seg.half[0], seg.half[1], seg.half[2]]}
              position={seg.center}
              friction={1}
            />
          ))}
          {/* ceiling collider (same depth as the ceiling slab) */}
          <CuboidCollider
            args={[W / 2, 0.05, (D - 0.08) / 2]}
            position={[0, house.wallHeight + 0.05, -0.04]}
            friction={1}
          />
        </>
      )}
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

      <group position={[0, 0, 0]}>
        <InteriorDetails house={house} walls={walls} />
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
