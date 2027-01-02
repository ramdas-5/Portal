import { FURNITURE, furnitureScale, type FurnitureAsset } from "@/data/assets";
import type { HouseDef, PartitionDef } from "@/data/houses";

/* ------------------------------------------------------------------ */
/*  Procedural house layout                                            */
/*  • Wall segments (with door openings) shared by physics + visuals.  */
/*  • Deterministic furniture placement per room with collision and    */
/*    doorway-clearance checks so walkways stay open.                  */
/* ------------------------------------------------------------------ */

/** Top surface of the house floor slab (local Y). */
export const FLOOR_TOP = 0.05;

export interface WallSegment {
  /** Local centre (x, y, z). */
  center: [number, number, number];
  /** Local half extents (hx, hy, hz). */
  half: [number, number, number];
  /** True for interior partition walls (slightly darker material). */
  interior: boolean;
}

/** Split a 1D wall run into pieces around a doorway opening. */
function splitRun(
  from: number,
  to: number,
  doorAt: number | null,
  doorWidth: number,
  doorTop: number,
  totalHeight: number,
): { a: number; b: number; y0: number; y1: number }[] {
  if (doorAt === null) return [{ a: from, b: to, y0: 0, y1: totalHeight }];
  const d0 = Math.max(from, doorAt - doorWidth / 2);
  const d1 = Math.min(to, doorAt + doorWidth / 2);
  const pieces: { a: number; b: number; y0: number; y1: number }[] = [];
  if (d0 - from > 0.01) pieces.push({ a: from, b: d0, y0: 0, y1: totalHeight });
  if (to - d1 > 0.01) pieces.push({ a: d1, b: to, y0: 0, y1: totalHeight });
  if (totalHeight - doorTop > 0.01) {
    pieces.push({ a: d0, b: d1, y0: doorTop, y1: totalHeight });
  }
  return pieces;
}

/**
 * Interior wall segments (with the main door opening) for houses whose
 * interior is being carved out of the map. Existing rooms keep their own
 * walls and return an empty list.
 */
export function buildWallSegments(house: HouseDef): WallSegment[] {
  if (house.existingInterior) return [];
  const { width: W, depth: D, wallHeight: H, wallThickness: T } = house;
  const segments: WallSegment[] = [];
  const doorTop = FLOOR_TOP + house.door.height;

  const addWallX = (
    z: number,
    from: number,
    to: number,
    doorAt: number | null,
    doorWidth: number,
    interior: boolean,
  ) => {
    for (const piece of splitRun(from, to, doorAt, doorWidth, doorTop, H)) {
      const len = piece.b - piece.a;
      segments.push({
        center: [(piece.a + piece.b) / 2, (piece.y0 + piece.y1) / 2, z],
        half: [len / 2, (piece.y1 - piece.y0) / 2, T / 2],
        interior,
      });
    }
  };

  const addWallZ = (
    x: number,
    from: number,
    to: number,
    doorAt: number | null,
    doorWidth: number,
    interior: boolean,
  ) => {
    for (const piece of splitRun(from, to, doorAt, doorWidth, doorTop, H)) {
      const len = piece.b - piece.a;
      segments.push({
        center: [x, (piece.y0 + piece.y1) / 2, (piece.a + piece.b) / 2],
        half: [T / 2, (piece.y1 - piece.y0) / 2, len / 2],
        interior,
      });
    }
  };

  // All walls sit just inside the map footprint so the carved exterior
  // facade stays flush and visible outside.
  const frontZ = D / 2 - T / 2 - 0.03;
  const backZ = -D / 2 + T / 2;
  const leftX = -W / 2 + T / 2;
  const rightX = W / 2 - T / 2;

  addWallX(frontZ, leftX - T / 2, rightX + T / 2, house.door.x, house.door.width, false);
  addWallX(backZ, leftX - T / 2, rightX + T / 2, null, 0, false);
  addWallZ(leftX, backZ - T / 2, frontZ + T / 2, null, 0, false);
  addWallZ(rightX, backZ - T / 2, frontZ + T / 2, null, 0, false);

  // Interior partition walls (none in the current real-house layouts).
  for (const p of house.partitions as PartitionDef[]) {
    if (p.axis === "x") {
      addWallZ(p.at, p.from, p.to, p.doorAt, p.doorWidth, true);
    } else {
      addWallX(p.at, p.from, p.to, p.doorAt, p.doorWidth, true);
    }
  }

  return segments;
}

/* --------------------------- RNG ---------------------------------- */

function hashString(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------- furniture layout -------------------------- */

export interface FurniturePlacement {
  key: string;
  assetId: string;
  roomId: string;
  /** Local centre X/Z. */
  x: number;
  z: number;
  /** Local base Y (floor = 0, or top of a supporting surface). */
  y: number;
  yaw: number;
  scale: number;
  /** Footprint half extents after rotation (world units). */
  halfX: number;
  halfZ: number;
  height: number;
  solid: boolean;
}

interface Rect {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

interface DoorClearance {
  x: number;
  z: number;
  r: number;
}

function collectDoorClearances(house: HouseDef): DoorClearance[] {
  if (house.doorClear) {
    return [{ x: house.doorClear.x, z: house.doorClear.z, r: house.doorClear.radius }];
  }
  const list: DoorClearance[] = [
    // Main entrance sits on the front wall: keep the inside landing free.
    { x: house.door.x, z: house.depth / 2 - 1.0, r: 1.2 },
  ];
  for (const p of house.partitions) {
    if (p.axis === "x") list.push({ x: p.at, z: p.doorAt, r: 1.05 });
    else list.push({ x: p.doorAt, z: p.at, r: 1.05 });
  }
  return list;
}

function overlaps(a: Rect, b: Rect, margin: number): boolean {
  return (
    a.x0 < b.x1 + margin &&
    a.x1 > b.x0 - margin &&
    a.z0 < b.z1 + margin &&
    a.z1 > b.z0 - margin
  );
}

function clearsDoors(rect: Rect, doors: DoorClearance[]): boolean {
  for (const door of doors) {
    const cx = Math.max(rect.x0, Math.min(door.x, rect.x1));
    const cz = Math.max(rect.z0, Math.min(door.z, rect.z1));
    const dist = Math.hypot(cx - door.x, cz - door.z);
    if (dist < door.r) return false;
  }
  return true;
}

function pick<T>(rng: () => number, options: T[]): T {
  return options[Math.floor(rng() * options.length) % options.length];
}

interface RoomPlanItem {
  assetIds: string[];
  /** "primary" = must place if physically possible, "extra" = optional. */
  weight: "primary" | "extra";
  /** Restrict supporting placement (surface items require this parent asset). */
  surfaceOn?: string[];
}

function planForRoom(type: string, rng: () => number): RoomPlanItem[] {
  switch (type) {
    case "bedroom": {
      const bed = pick(rng, ["bedSingle", "bedDouble", "bedDouble", "bedBunk"]);
      const nightstand = pick(rng, ["sideTableDrawers", "sideTable"]);
      const wardrobe = pick(rng, ["bookcaseClosedDoors", "bookcaseClosed", "bookcaseClosedWide"]);
      return [
        { assetIds: [bed, "bedSingle", "bedBunk"], weight: "primary" },
        { assetIds: [nightstand, "sideTable"], weight: "primary" },
        { assetIds: [wardrobe, "bookcaseClosed"], weight: "extra" },
        { assetIds: ["pillow"], weight: "extra" },
        { assetIds: ["lampRoundTable"], weight: "extra", surfaceOn: ["sideTableDrawers", "sideTable"] },
        { assetIds: ["rugRound", "rugRounded"], weight: "extra" },
      ];
    }
    case "living": {
      const sofa = pick(rng, ["loungeSofa", "loungeDesignSofa"]);
      const table = pick(rng, ["tableCoffee", "tableCoffeeGlass"]);
      const rug = pick(rng, ["rugRectangle", "rugRounded", "rugRound"]);
      return [
        { assetIds: [sofa, "loungeChair"], weight: "primary" },
        { assetIds: [table], weight: "primary" },
        { assetIds: ["cabinetTelevision"], weight: "extra" },
        { assetIds: ["televisionModern"], weight: "extra", surfaceOn: ["cabinetTelevision"] },
        { assetIds: [rug], weight: "extra" },
        { assetIds: ["pottedPlant"], weight: "extra" },
        { assetIds: ["lampRoundFloor"], weight: "extra" },
        { assetIds: ["loungeChair"], weight: "extra" },
        { assetIds: ["sideTable"], weight: "extra" },
      ];
    }
    case "kitchen": {
      const fridge = pick(rng, ["kitchenFridge", "kitchenFridgeSmall"]);
      const counter = pick(rng, ["kitchenCabinet", "kitchenCabinetDrawer"]);
      const cooking = pick(rng, ["kitchenStove", "kitchenSink"]);
      const dining = pick(rng, ["table", "tableCloth"]);
      return [
        { assetIds: [fridge, "kitchenFridgeSmall"], weight: "primary" },
        { assetIds: [counter], weight: "primary" },
        { assetIds: [cooking], weight: "primary" },
        { assetIds: [dining], weight: "primary" },
        { assetIds: ["chair", "chairCushion"], weight: "extra" },
        { assetIds: ["chair", "chairModernCushion"], weight: "extra" },
        { assetIds: ["kitchenMicrowave", "kitchenCoffeeMachine"], weight: "extra", surfaceOn: ["kitchenCabinet", "kitchenCabinetDrawer"] },
        { assetIds: ["toaster", "kitchenBlender"], weight: "extra", surfaceOn: ["kitchenCabinet", "kitchenCabinetDrawer"] },
        { assetIds: ["trashcan"], weight: "extra" },
      ];
    }
    case "study":
    default: {
      const bookshelf = pick(rng, ["bookcaseClosedWide", "bookcaseOpen"]);
      return [
        { assetIds: ["desk"], weight: "primary" },
        { assetIds: ["chairDesk", "chair"], weight: "primary" },
        { assetIds: [bookshelf, "bookcaseOpen"], weight: "extra" },
        { assetIds: ["computerScreen"], weight: "extra", surfaceOn: ["desk"] },
        { assetIds: ["computerKeyboard"], weight: "extra", surfaceOn: ["desk"] },
        { assetIds: ["lampSquareTable"], weight: "extra", surfaceOn: ["desk"] },
        { assetIds: ["pottedPlant"], weight: "extra" },
        { assetIds: ["rugRectangle", "rugRound"], weight: "extra" },
      ];
    }
  }
}

function footprintsAt(
  asset: FurnitureAsset,
  x: number,
  z: number,
  yaw: number,
): { halfX: number; halfZ: number; width: number; depth: number } {
  const s = furnitureScale(asset.id);
  const swapped = Math.abs(Math.sin(yaw)) > 0.5;
  const width = asset.w * s;
  const depth = asset.d * s;
  return {
    halfX: (swapped ? depth : width) / 2,
    halfZ: (swapped ? width : depth) / 2,
    width,
    depth,
  };
}

interface Candidate {
  x: number;
  z: number;
  yaw: number;
}

function wallCandidates(room: Rect, asset: FurnitureAsset, margin: number): Candidate[] {
  const s = furnitureScale(asset.id);
  const result: Candidate[] = [];
  // Wall sides: 0 north (z0), 1 south (z1), 2 west (x0), 3 east (x1).
  const sides = [0, 1, 2, 3];
  for (const side of sides) {
    const horizontal = side < 2; // along X
    const spanMin = horizontal ? room.x0 + margin : room.z0 + margin;
    const spanMax = horizontal ? room.x1 - margin : room.z1 - margin;
    const length = spanMax - spanMin;
    if (length <= 0.3) continue;
    const steps = Math.max(1, Math.floor(length / 0.45));
    for (let i = 0; i <= steps; i += 1) {
      const along = spanMin + (length * i) / Math.max(1, steps);
      if (side === 0) {
        const z = room.z0 + margin + (asset.d * s) / 2;
        result.push({ x: along, z, yaw: 0 });
      } else if (side === 1) {
        const z = room.z1 - margin - (asset.d * s) / 2;
        result.push({ x: along, z, yaw: Math.PI });
      } else if (side === 2) {
        const x = room.x0 + margin + (asset.d * s) / 2;
        result.push({ x, z: along, yaw: Math.PI / 2 });
      } else {
        const x = room.x1 - margin - (asset.d * s) / 2;
        result.push({ x, z: along, yaw: -Math.PI / 2 });
      }
    }
  }
  return result;
}

function floorCandidates(room: Rect, asset: FurnitureAsset, rng: () => number): Candidate[] {
  const result: Candidate[] = [];
  const margin = 0.7;
  for (let x = room.x0 + margin; x <= room.x1 - margin; x += 0.55) {
    for (let z = room.z0 + margin; z <= room.z1 - margin; z += 0.55) {
      for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        result.push({ x, z, yaw });
      }
    }
  }
  // Shuffle deterministically so furniture doesn't always line up in a row.
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Extra pieces tried after the main plan so no room looks empty. */
const FILL_POOL: Record<string, string[]> = {
  bedroom: ["bookcaseClosed", "bookcaseClosedDoors", "rugRound", "rugRounded", "pottedPlant", "loungeChair", "sideTable"],
  living: ["pottedPlant", "loungeChair", "rugRounded", "sideTable", "bookcaseClosed", "lampRoundFloor", "chair"],
  study: ["bookcaseOpen", "bookcaseClosedWide", "rugRectangle", "rugRound", "pottedPlant", "loungeChair", "sideTable"],
  kitchen: ["stoolBar", "trashcan", "chair", "pottedPlant", "rugRounded", "sideTable"],
};

export function generateFurnitureLayout(house: HouseDef): FurniturePlacement[] {
  const rng = mulberry32(hashString(house.id) || 1);
  const doors = collectDoorClearances(house);
  const placements: FurniturePlacement[] = [];
  const solidRects = new Map<string, Rect>();
  let counter = 0;

  for (const room of house.rooms) {
    const [x0, z0, x1, z1] = room.bounds;
    const roomRect: Rect = { x0, z0, x1, z1 };
    const doorClear = (rect: Rect) => clearsDoors(rect, doors);

    const placeOne = (assetId: string, surfaceOn?: string[]): boolean => {
      const asset = FURNITURE[assetId];
      if (!asset) return false;

      // Surface items sit on top of a previously placed supporting piece.
      if (surfaceOn) {
        const parent = placements.find(
          (p) => p.roomId === room.id && surfaceOn.includes(p.assetId),
        );
        if (!parent) return false;
        const surfaceCount = placements.filter((p) => p.y > 0.05 && p.roomId === room.id).length;
        const offset = (surfaceCount % 3 - 1) * Math.min(0.35, parent.halfX * 0.45);
        const yaw = parent.yaw;
        const swapped = Math.abs(Math.sin(yaw)) > 0.5;
        const ox = swapped ? 0 : offset;
        const oz = swapped ? offset : 0;
        const fp = footprintsAt(asset, 0, 0, yaw);
        placements.push({
          key: `${house.id}-${room.id}-${counter++}`,
          assetId,
          roomId: room.id,
          x: parent.x + ox,
          z: parent.z + oz,
          y: parent.y + parent.height,
          yaw,
          scale: furnitureScale(assetId),
          halfX: fp.halfX,
          halfZ: fp.halfZ,
          height: asset.h * furnitureScale(asset.id),
          solid: false,
        });
        return true;
      }

      const isDecor = asset.slot === "decor" || asset.slot === "surface";
      const margin = isDecor ? 0.4 : 0.14;
      const candidates =
        asset.slot === "wall"
          ? wallCandidates(roomRect, asset, margin)
          : floorCandidates(roomRect, asset, rng);

      for (const cand of candidates) {
        const fp = footprintsAt(asset, cand.x, cand.z, cand.yaw);
        const rect: Rect = {
          x0: cand.x - fp.halfX,
          z0: cand.z - fp.halfZ,
          x1: cand.x + fp.halfX,
          z1: cand.z + fp.halfZ,
        };
        // Must stay inside the room.
        if (
          rect.x0 < x0 + 0.05 ||
          rect.x1 > x1 - 0.05 ||
          rect.z0 < z0 + 0.05 ||
          rect.z1 > z1 - 0.05
        ) {
          continue;
        }
        if (!doorClear(rect)) continue;

        const blocks = asset.solid;
        if (blocks) {
          let clash = false;
          for (const placedRect of solidRects.values()) {
            if (overlaps(rect, placedRect, 0.1)) {
              clash = true;
              break;
            }
          }
          if (clash) continue;
        } else {
          // Decor: only keep clear of other decor and doorways.
          let clash = false;
          for (const p of placements) {
            if (p.roomId !== room.id || p.solid) continue;
            const pr: Rect = {
              x0: p.x - p.halfX,
              z0: p.z - p.halfZ,
              x1: p.x + p.halfX,
              z1: p.z + p.halfZ,
            };
            if (overlaps(rect, pr, 0.04)) {
              clash = true;
              break;
            }
          }
          if (clash) continue;
          // Keep rugs clear of big solid pieces so they don't clip through them.
          if (asset.id.startsWith("rug")) {
            for (const placedRect of solidRects.values()) {
              if (overlaps(rect, placedRect, -0.1)) {
                clash = true;
                break;
              }
            }
            if (clash) continue;
          }
        }

        const placement: FurniturePlacement = {
          key: `${house.id}-${room.id}-${counter++}`,
          assetId,
          roomId: room.id,
          x: cand.x,
          z: cand.z,
          y: FLOOR_TOP,
          yaw: cand.yaw,
          scale: furnitureScale(assetId),
          halfX: fp.halfX,
          halfZ: fp.halfZ,
          height: asset.h * furnitureScale(asset.id),
          solid: blocks,
        };
        placements.push(placement);
        if (blocks) solidRects.set(placement.key, rect);
        return true;
      }
      return false;
    };

    const plan = planForRoom(room.type, rng);
    for (const item of plan) {
      if (item.assetIds.some((id) => placeOne(id, item.surfaceOn))) continue;
    }

    // Fill pass: add extra pieces while the room still has space.
    const roomCount = () => placements.filter((p) => p.roomId === room.id).length;
    const pool = FILL_POOL[room.type] ?? FILL_POOL.study;
    for (const assetId of pool) {
      if (roomCount() >= 11) break;
      placeOne(assetId);
    }
  }

  return placements;
}
