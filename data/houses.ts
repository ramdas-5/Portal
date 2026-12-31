import type { Vec3 } from "@/types";

/* ------------------------------------------------------------------ */
/*  ACCESSIBLE HOUSES                                                  */
/*  Each house is built from colliders + meshes at runtime. Local      */
/*  coordinates: origin at the centre of the floor, door on +Z (south).*/
/*  `yaw` rotates the whole house; the door then faces local +Z.       */
/*  Positions were verified against the island terrain heightmap.      */
/* ------------------------------------------------------------------ */

export type RoomType = "living" | "bedroom" | "kitchen" | "study";

export interface RoomDef {
  id: string;
  type: RoomType;
  /** Interior rectangle in local coordinates: [x0, z0, x1, z1]. */
  bounds: [number, number, number, number];
}

export interface PartitionDef {
  /** Wall line orientation: "x" = wall runs along Z at local x = at. */
  axis: "x" | "z";
  at: number;
  /** Extent along the other axis (local coordinates). */
  from: number;
  to: number;
  /** Centre of the doorway along the other axis. */
  doorAt: number;
  doorWidth: number;
  doorHeight: number;
}

export interface HousePetDef {
  petId: string;
  roomId: string;
  /** Deterministic seed offset for this pet's wander pattern. */
  seed: number;
}

export interface HouseDef {
  id: string;
  name: string;
  position: Vec3;
  yaw: number;
  width: number;
  depth: number;
  wallHeight: number;
  wallThickness: number;
  /** Main entrance on the south (local +Z) wall. */
  door: { x: number; width: number; height: number };
  partitions: PartitionDef[];
  rooms: RoomDef[];
  pets: HousePetDef[];
  /** Small rooftop flat area dimensions (for the jump pad landing). */
  roofHeight: number;
  accent: string;
}

const WALL_HEIGHT = 2.7;
const WALL_THICKNESS = 0.24;
const DOOR_WIDTH = 1.5;
const DOOR_HEIGHT = 2.1;

export const HOUSES: HouseDef[] = [
  {
    id: "house-plaza",
    name: "Plaza Cottage",
    // Central plaza, east-facing door toward the spawn point.
    position: [-18, 11.74, -11],
    yaw: Math.PI / 2,
    width: 8,
    depth: 6,
    wallHeight: WALL_HEIGHT,
    wallThickness: WALL_THICKNESS,
    door: { x: 1.6, width: DOOR_WIDTH, height: DOOR_HEIGHT },
    partitions: [
      {
        axis: "x",
        at: -0.5,
        from: -3,
        to: 3,
        doorAt: 0.2,
        doorWidth: 1.3,
        doorHeight: DOOR_HEIGHT,
      },
    ],
    rooms: [
      { id: "bedroom", type: "bedroom", bounds: [-3.88, -2.88, -0.62, 2.88] },
      { id: "living", type: "living", bounds: [-0.38, -2.88, 3.88, 2.88] },
    ],
    pets: [{ petId: "cat", roomId: "living", seed: 7 }],
    roofHeight: WALL_HEIGHT + 0.24,
    accent: "#5ee7ff",
  },
  {
    id: "house-makers",
    name: "Makers' House",
    // Large flat plaza south of the Projects beacon.
    position: [11, 0, 61],
    yaw: Math.PI,
    width: 10,
    depth: 8,
    wallHeight: WALL_HEIGHT,
    wallThickness: WALL_THICKNESS,
    door: { x: -2, width: DOOR_WIDTH, height: DOOR_HEIGHT },
    partitions: [
      { axis: "x", at: 1, from: -4, to: 4, doorAt: -2, doorWidth: 1.3, doorHeight: DOOR_HEIGHT },
      { axis: "z", at: 0.5, from: 1, to: 5, doorAt: 3, doorWidth: 1.3, doorHeight: DOOR_HEIGHT },
    ],
    rooms: [
      { id: "living", type: "living", bounds: [-4.88, -3.88, 0.88, 3.88] },
      { id: "bedroom", type: "bedroom", bounds: [1.12, -3.88, 4.88, 0.38] },
      { id: "study", type: "study", bounds: [1.12, 0.62, 4.88, 3.88] },
    ],
    pets: [{ petId: "dog", roomId: "living", seed: 21 }],
    roofHeight: WALL_HEIGHT + 0.24,
    accent: "#a78bfa",
  },
  {
    id: "house-academy",
    name: "Academy House",
    // Flat lawn west of the Academy beacon.
    position: [-42, 12.38, -108],
    yaw: 0,
    width: 10,
    depth: 8,
    wallHeight: WALL_HEIGHT,
    wallThickness: WALL_THICKNESS,
    door: { x: 2, width: DOOR_WIDTH, height: DOOR_HEIGHT },
    partitions: [
      { axis: "x", at: -0.5, from: -4, to: 4, doorAt: 0.8, doorWidth: 1.3, doorHeight: DOOR_HEIGHT },
      { axis: "z", at: -0.55, from: -0.5, to: 5, doorAt: 2, doorWidth: 1.3, doorHeight: DOOR_HEIGHT },
    ],
    rooms: [
      { id: "bedroom", type: "bedroom", bounds: [-4.88, -3.88, -0.62, 3.88] },
      { id: "kitchen", type: "kitchen", bounds: [-0.38, -3.88, 4.88, -0.67] },
      { id: "living", type: "living", bounds: [-0.38, -0.43, 4.88, 3.88] },
    ],
    pets: [{ petId: "parrot", roomId: "living", seed: 33 }],
    roofHeight: WALL_HEIGHT + 0.24,
    accent: "#fbbf24",
  },
  {
    id: "house-garden",
    name: "Garden Lodge",
    // Quiet flat lawn beside the Legacy Garden.
    position: [72, -1.21, 44],
    yaw: 0,
    width: 8,
    depth: 6,
    wallHeight: WALL_HEIGHT,
    wallThickness: WALL_THICKNESS,
    door: { x: -1.6, width: DOOR_WIDTH, height: DOOR_HEIGHT },
    partitions: [
      { axis: "x", at: 0.5, from: -3, to: 3, doorAt: 0.8, doorWidth: 1.3, doorHeight: DOOR_HEIGHT },
    ],
    rooms: [
      { id: "living", type: "living", bounds: [-3.88, -2.88, 0.38, 2.88] },
      { id: "bedroom", type: "bedroom", bounds: [0.62, -2.88, 3.88, 2.88] },
    ],
    pets: [{ petId: "bunny", roomId: "living", seed: 45 }],
    roofHeight: WALL_HEIGHT + 0.24,
    accent: "#34d399",
  },
];

export function getHouse(id: string): HouseDef | undefined {
  return HOUSES.find((house) => house.id === id);
}

/** Transform a house-local XZ point into world XZ. */
export function houseToWorld(
  house: HouseDef,
  localX: number,
  localZ: number,
): [number, number] {
  const c = Math.cos(house.yaw);
  const s = Math.sin(house.yaw);
  return [house.position[0] + localX * c + localZ * s, house.position[2] - localX * s + localZ * c];
}
