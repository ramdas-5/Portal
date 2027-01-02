import type { Vec3 } from "@/types";

/* ------------------------------------------------------------------ */
/*  EXISTING SKYLOFT HOUSES                                            */
/*  These are the four real buildings already present in skyloft.glb. */
/*  No house shells are generated: each entry reuses the map's own     */
/*  walls/roof (cutting only the doorway opening where needed), lines  */
/*  the interior with a floor overlay, furniture and a warm light, and */
/*  keeps the real entrance walkable.                                  */
/*                                                                     */
/*  Local coordinates: origin at the house reference point on the      */
/*  floor plane minus FLOOR_TOP (0.05), +Z pointing out of the front   */
/*  door, +X to the right when looking at the facade from outside.     */
/* ------------------------------------------------------------------ */

export type RoomType = "living" | "bedroom" | "kitchen" | "study";

export interface RoomDef {
  id: string;
  type: RoomType;
  /** Usable interior rectangle in local coordinates: [x0, z0, x1, z1]. */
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

/** Local-space axis-aligned box (relative to house origin, before yaw). */
export interface CutBox {
  min: [number, number, number];
  max: [number, number, number];
}

export interface DoorCutDef {
  /** Local Z where the cut starts (inside the doorway / room). */
  back: number;
  /** Local Z where the cut ends (outside the facade). */
  front: number;
  /** Extra width removed beyond the door opening on each side. */
  padX?: number;
  /** Extra height removed above the door opening. */
  padTop?: number;
  /** Local Y where the cut starts (kept above the floor surface). */
  yMin?: number;
}

export interface DoorFrameDef {
  /** Local Z where the timber doorway reveal begins (inside). */
  back: number;
  /** Local Z where the timber doorway reveal ends (outside). */
  front: number;
}

export interface DoorDef {
  x: number;
  width: number;
  height: number;
  /** Timber trim around the doorway (also hides carved triangle edges). */
  frame?: DoorFrameDef;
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
  /** Main entrance on the front (local +Z) wall. */
  door: DoorDef;
  partitions: PartitionDef[];
  rooms: RoomDef[];
  pets: HousePetDef[];
  accent: string;
  /**
   * True when skyloft.glb already contains a hollow room (walls, floor and
   * ceiling) that can be furnished without building an interior shell.
   */
  existingInterior: boolean;
  /** Local Y of the ceiling underside (used for the hanging lamp/light). */
  ceilingHeight: number;
  /** Local rectangle covered by the floor overlay: [x0, z0, x1, z1]. */
  floorBounds: [number, number, number, number];
  /** Extra floor rectangles (same format) for irregular real rooms. */
  floorPatches?: [number, number, number, number][];
  /**
   * Optional larger collision-only floor rectangle (same format) that
   * catches any gaps in the real map floor without adding visible geometry.
   */
  floorCatch?: [number, number, number, number];
  /** Map triangles whose volume intersects this local box are removed. */
  roomCut?: CutBox;
  /** Map triangles inside this doorway box are removed. */
  doorCut?: DoorCutDef;
  /** Optional override for the furniture doorway-clearance circle. */
  doorClear?: { x: number; z: number; radius: number };
}

/* Floor surface sits 5 cm above the local origin (matches houseLayout). */
const FLOOR_TOP = 0.05;

/*
 * Yellow cottage tucked under the Central Plaza terrace.
 * The real facade is rotated ~49 deg and faces south-east; we align the
 * interior room with that facade, carve the cavity behind it and cut a
 * doorway through the single facade panel.
 */
const PLAZA_YAW = 0.85521;

/*
 * Extra rooms found inside the larger real Skyloft buildings (central hall,
 * academy wings, workshops, lodges). Each entry reuses the real walls/floor
 * of the building (existingInterior) and only adds a floor overlay, light,
 * furniture and colliders so no building on the map is empty.
 * Bounds are world-space [x0, x1, z0, z1]; axis-aligned (yaw 0).
 */
type MapRoomSpec = [type: RoomType, x0: number, x1: number, z0: number, z1: number];

function makeMapHouse(
  id: string,
  name: string,
  accent: string,
  cx: number,
  cz: number,
  floor: number,
  top: number,
  rooms: MapRoomSpec[],
): HouseDef {
  let x0 = Infinity;
  let x1 = -Infinity;
  let z0 = Infinity;
  let z1 = -Infinity;
  for (const [, rx0, rx1, rz0, rz1] of rooms) {
    x0 = Math.min(x0, rx0);
    x1 = Math.max(x1, rx1);
    z0 = Math.min(z0, rz0);
    z1 = Math.max(z1, rz1);
  }
  const height = Math.max(2.4, top - floor);
  return {
    id,
    name,
    position: [cx, floor - FLOOR_TOP, cz],
    yaw: 0,
    width: x1 - x0,
    depth: z1 - z0,
    wallHeight: height,
    wallThickness: 0.2,
    door: { x: 0, width: 1.6, height: 2.2 },
    partitions: [],
    rooms: rooms.map(([type, rx0, rx1, rz0, rz1], i) => ({
      id: `room-${i}`,
      type,
      bounds: [rx0 - cx, rz0 - cz, rx1 - cx, rz1 - cz] as [number, number, number, number],
    })),
    pets: [],
    accent,
    existingInterior: true,
    ceilingHeight: height,
    floorBounds: [x0 - cx, z0 - cz, x1 - cx, z1 - cz],
    // Keep the whole floor usable: the entry ways already exist in the map.
    doorClear: { x: 0, z: 9999, radius: 0.01 },
  };
}

const MAP_HOUSES: HouseDef[] = [
  makeMapHouse("house-hall", "Central Hall", "#f472b6", -0.7, -37.2, 17.1, 20.7, [
    ["living", -12, -2, -48, -36],
    ["study", -2, 8, -48, -36],
    ["bedroom", -12, -2, -36, -24],
    ["kitchen", -2, 8, -36, -24],
  ]),
  makeMapHouse("house-north-wing", "Academy North Wing", "#60a5fa", -34.1, -108, 4.6, 12.5, [
    ["living", -42, -33, -118, -108],
    ["study", -33, -24, -118, -108],
    ["bedroom", -42, -33, -108, -98],
    ["kitchen", -33, -24, -108, -98],
  ]),
  makeMapHouse("house-west-tower", "Academy West Tower", "#818cf8", -70.9, -66.8, 5, 12.4, [
    ["study", -76, -71, -72, -62],
    ["living", -71, -66, -72, -62],
  ]),
  makeMapHouse("house-east-tower", "Academy East Tower", "#a78bfa", -48.6, -69.1, 6, 12.4, [
    ["study", -52, -46, -74, -64],
  ]),
  makeMapHouse("house-lodge", "Hill Lodge", "#fbbf24", -17.9, 42.7, 0, 3.6, [
    ["living", -20, -16, 38, 43],
    ["bedroom", -20, -16, 43, 48],
  ]),
  makeMapHouse("house-workshop", "Makers' Workshop", "#34d399", 44.3, -38.5, -0.6, 3.5, [
    ["living", 40, 50, -46, -39],
    ["study", 40, 50, -39, -32],
  ]),
  makeMapHouse("house-gallery", "Academy Gallery", "#38bdf8", -55.4, -89.6, 17.8, 23.2, [
    ["study", -58, -52, -94, -86],
  ]),
  makeMapHouse("house-attic", "Academy Attic", "#c084fc", -44.9, -81.7, 12.4, 17.2, [
    ["living", -48, -42, -84, -78],
  ]),
  makeMapHouse("house-cellar", "Plaza Cellar", "#f97316", -16.9, -62.3, -0.9, 4.0, [
    ["study", -20, -14, -66, -62],
    ["bedroom", -20, -14, -62, -58],
  ]),
];

export const HOUSES: HouseDef[] = [
  {
    id: "house-plaza",
    name: "Plaza Cottage",
    // Door centre on the real facade (-15.53, 2.1, -6.38); room extends inward.
    position: [-17.1149, 2.05, -7.7577],
    yaw: PLAZA_YAW,
    width: 5.2,
    depth: 4.2,
    wallHeight: 2.75,
    wallThickness: 0.16,
    door: {
      x: 0,
      width: 1.55,
      height: 2.25,
      frame: { back: 1.88, front: 2.24 },
    },
    partitions: [],
    rooms: [{ id: "living", type: "living", bounds: [-2.3, -1.8, 2.3, 1.8] }],
    pets: [{ petId: "cat", roomId: "living", seed: 7 }],
    accent: "#5ee7ff",
    existingInterior: false,
    ceilingHeight: 2.75,
    // Stops just behind the real facade (local z = 2.10) so the slab edge
    // never z-fights with or pokes through the map wall.
    floorBounds: [-2.56, -2.06, 2.56, 2.09],
    roomCut: { min: [-2.56, -0.05, -2.06], max: [2.56, 2.95, 1.99] },
    doorCut: { back: 1.72, front: 2.55, padX: 0.1, padTop: 0.08, yMin: 0.03 },
    doorClear: { x: 0, z: 1.2, radius: 1.05 },
  },
  {
    id: "house-garden",
    name: "Garden Study",
    // Small open timber bay in the lower storey of Legacy Garden. The bay is
    // rotated -25 deg relative to the map axes; its floor has gaps, so we add
    // a flat floor overlay and furnish the existing room.
    position: [83.7, -1.5, 36.1],
    yaw: -0.436332,
    width: 3.0,
    depth: 3.4,
    wallHeight: 2.8,
    wallThickness: 0.2,
    door: {
      x: 0.25,
      width: 2.0,
      height: 3.1,
    },
    partitions: [],
    rooms: [{ id: "study", type: "study", bounds: [-0.86, -1.67, 1.37, 1.28] }],
    pets: [{ petId: "bunny", roomId: "study", seed: 45 }],
    accent: "#34d399",
    existingInterior: true,
    ceilingHeight: 3.58,
    // Real bay interior: local x [-0.92, 1.43], z [-1.74, open front].
    floorBounds: [-0.9, -1.72, 1.42, 1.45],
    doorClear: { x: 0.25, z: 0.9, radius: 0.68 },
  },
  {
    id: "house-teal",
    name: "Terrace Study",
    // Round teal house on the Artisan's Terrace; its round room already
    // exists inside the hill. Door faces west onto the terrace.
    position: [98.9, 4.66, -8.65],
    yaw: -Math.PI / 2,
    width: 7.2,
    depth: 8.4,
    wallHeight: 3.2,
    wallThickness: 0.2,
    door: {
      x: 0.7,
      width: 1.5,
      height: 2.5,
    },
    partitions: [],
    rooms: [{ id: "study", type: "study", bounds: [-2.35, -2.75, 2.35, 2.75] }],
    pets: [{ petId: "parrot", roomId: "study", seed: 33 }],
    accent: "#2dd4bf",
    existingInterior: true,
    ceilingHeight: 4.65,
    floorBounds: [-2.4, -2.8, 2.4, 3.0],
    doorClear: { x: 0.7, z: 2.7, radius: 1.0 },
  },
  {
    id: "house-red",
    name: "Round Hill House",
    // Red round house beside Makers' Plaza. Its existing cave-like room
    // sits behind the sunflower facade; carve a doorway and furnish the
    // real room as a bedroom.
    position: [54.1, 1.22, -38.9],
    yaw: 0,
    width: 5.8,
    depth: 6.2,
    wallHeight: 2.75,
    wallThickness: 0.2,
    door: {
      x: -1.8,
      width: 1.45,
      height: 2.45,
      frame: { back: 2.9, front: 3.74 },
    },
    partitions: [],
    rooms: [{ id: "bedroom", type: "bedroom", bounds: [-1.85, -1.6, 2.0, 1.15] }],
    pets: [{ petId: "dog", roomId: "bedroom", seed: 21 }],
    accent: "#f87171",
    existingInterior: true,
    ceilingHeight: 3.92,
    floorBounds: [-1.95, -1.7, 2.05, 1.2],
    // Extra slabs over holes near the front and left wall of the real room.
    floorPatches: [
      [-1.5, 1.2, 0.55, 3.05],
      [-2.6, -0.5, -1.95, 1.7],
      [-3.35, 0.6, -2.6, 1.25],
    ],
    // Invisible floor coverage over the whole real room footprint.
    floorCatch: [-3.25, -3.55, 3.25, 3.2],
    doorCut: { back: 1.35, front: 3.72, padX: 0.08, padTop: 0.05, yMin: 0.055 },
    doorClear: { x: -1.8, z: 0.95, radius: 0.9 },
  },
  ...MAP_HOUSES,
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
