import * as THREE from "three";
import { HOUSES, type CutBox, type HouseDef } from "@/data/houses";
import { FLOOR_TOP } from "@/lib/houseLayout";

/* ------------------------------------------------------------------ */
/*  Map geometry cuts for the accessible real houses                   */
/*                                                                     */
/*  skyloft.glb merges huge parts of the island into single meshes      */
/*  with very large triangles, so filtering whole triangles by centroid */
/*  would carve away far more than intended. Instead every triangle    */
/*  that touches a house cut box is geometrically split against the box */
/*  planes; the part outside the house volume is kept with interpolated */
/*  normals and UVs, the part inside is discarded.                     */
/* ------------------------------------------------------------------ */

interface CutSet {
  id: string;
  houseMatrix: THREE.Matrix4;
  invHouseMatrix: THREE.Matrix4;
  boxes: { box: CutBox; worldBox: THREE.Box3 }[];
}

interface LocalCutSet extends CutSet {
  toHouse: THREE.Matrix4;
  toMesh: THREE.Matrix4;
}

interface PolyVertex {
  p: THREE.Vector3;
  n: number[];
  uv: number[];
}

type Poly = PolyVertex[];

export function collectHouseCutBoxes(house: HouseDef): CutBox[] {
  const boxes: CutBox[] = [];
  if (house.roomCut) boxes.push(house.roomCut);
  if (house.doorCut) {
    const dc = house.doorCut;
    const padX = dc.padX ?? 0;
    const padTop = dc.padTop ?? 0;
    const half = house.door.width / 2 + padX;
    boxes.push({
      min: [house.door.x - half, dc.yMin ?? 0.02, dc.back],
      max: [house.door.x + half, FLOOR_TOP + house.door.height + padTop, dc.front],
    });
  }
  return boxes;
}

function buildCutSets(): CutSet[] {
  const sets: CutSet[] = [];
  for (const house of HOUSES) {
    const boxes = collectHouseCutBoxes(house);
    if (boxes.length === 0) continue;
    const houseMatrix = new THREE.Matrix4().compose(
      new THREE.Vector3(house.position[0], house.position[1], house.position[2]),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), house.yaw),
      new THREE.Vector3(1, 1, 1),
    );
    const invHouseMatrix = houseMatrix.clone().invert();
    const worldBoxes = boxes.map((box) => {
      const wb = new THREE.Box3();
      const corner = new THREE.Vector3();
      for (let ix = 0; ix < 2; ix += 1) {
        for (let iy = 0; iy < 2; iy += 1) {
          for (let iz = 0; iz < 2; iz += 1) {
            corner
              .set(ix ? box.max[0] : box.min[0], iy ? box.max[1] : box.min[1], iz ? box.max[2] : box.min[2])
              .applyMatrix4(houseMatrix);
            wb.expandByPoint(corner);
          }
        }
      }
      wb.expandByScalar(0.002);
      return { box, worldBox: wb };
    });
    sets.push({ id: house.id, houseMatrix, invHouseMatrix, boxes: worldBoxes });
  }
  return sets;
}

function cloneVertex(v: PolyVertex): PolyVertex {
  return { p: v.p.clone(), n: [v.n[0], v.n[1], v.n[2]], uv: [v.uv[0], v.uv[1]] };
}

function lerpVertex(a: PolyVertex, b: PolyVertex, t: number): PolyVertex {
  return {
    p: a.p.clone().lerp(b.p, t),
    n: [
      a.n[0] + (b.n[0] - a.n[0]) * t,
      a.n[1] + (b.n[1] - a.n[1]) * t,
      a.n[2] + (b.n[2] - a.n[2]) * t,
    ],
    uv: [a.uv[0] + (b.uv[0] - a.uv[0]) * t, a.uv[1] + (b.uv[1] - a.uv[1]) * t],
  };
}

/** Clip a convex polygon against one axis-aligned plane. */
function clipPolyPlane(
  poly: Poly,
  axis: 0 | 1 | 2,
  bound: number,
  keepGreater: boolean,
): Poly | null {
  const inside = (v: PolyVertex) => {
    const value = axis === 0 ? v.p.x : axis === 1 ? v.p.y : v.p.z;
    return keepGreater ? value >= bound : value <= bound;
  };
  const out: Poly = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const aIn = inside(a);
    const bIn = inside(b);
    if (aIn) out.push(a);
    if (aIn !== bIn) {
      const av = axis === 0 ? a.p.x : axis === 1 ? a.p.y : a.p.z;
      const bv = axis === 0 ? b.p.x : axis === 1 ? b.p.y : b.p.z;
      const denom = bv - av;
      if (Math.abs(denom) > 1e-12) {
        const t = Math.min(1, Math.max(0, (bound - av) / denom));
        out.push(lerpVertex(a, b, t));
      }
    }
  }
  if (out.length < 3) return null;
  return out;
}

/** Subtract an axis-aligned box from a convex polygon. */
function subtractBox(poly: Poly, box: CutBox): Poly[] {
  let remaining: Poly | null = poly;
  const pieces: Poly[] = [];
  const planes: { axis: 0 | 1 | 2; bound: number; keepGreater: boolean }[] = [
    { axis: 0, bound: box.min[0], keepGreater: true },
    { axis: 0, bound: box.max[0], keepGreater: false },
    { axis: 1, bound: box.min[1], keepGreater: true },
    { axis: 1, bound: box.max[1], keepGreater: false },
    { axis: 2, bound: box.min[2], keepGreater: true },
    { axis: 2, bound: box.max[2], keepGreater: false },
  ];
  for (const plane of planes) {
    if (!remaining) break;
    const outside = clipPolyPlane(remaining, plane.axis, plane.bound, !plane.keepGreater);
    if (outside) pieces.push(outside);
    remaining = clipPolyPlane(remaining, plane.axis, plane.bound, plane.keepGreater);
  }
  return pieces;
}

function polyBounds(poly: Poly): { min: [number, number, number]; max: [number, number, number] } {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const v of poly) {
    min[0] = Math.min(min[0], v.p.x);
    min[1] = Math.min(min[1], v.p.y);
    min[2] = Math.min(min[2], v.p.z);
    max[0] = Math.max(max[0], v.p.x);
    max[1] = Math.max(max[1], v.p.y);
    max[2] = Math.max(max[2], v.p.z);
  }
  return { min, max };
}

function polyOverlapsBox(poly: Poly, box: CutBox): boolean {
  const b = polyBounds(poly);
  return (
    b.max[0] >= box.min[0] &&
    b.min[0] <= box.max[0] &&
    b.max[1] >= box.min[1] &&
    b.min[1] <= box.max[1] &&
    b.max[2] >= box.min[2] &&
    b.min[2] <= box.max[2]
  );
}

/** Clip a polygon (in mesh-local space) against every box of one house. */
function clipPolyByHouse(poly: Poly, cut: LocalCutSet): Poly[] {
  const localPoly: Poly = poly.map((v) => {
    const c = cloneVertex(v);
    c.p.applyMatrix4(cut.toHouse);
    return c;
  });
  const anyOverlap = cut.boxes.some((entry) => polyOverlapsBox(localPoly, entry.box));
  if (!anyOverlap) return [poly];

  let pieces: Poly[] = [localPoly];
  for (const entry of cut.boxes) {
    const next: Poly[] = [];
    for (const piece of pieces) {
      if (!polyOverlapsBox(piece, entry.box)) {
        next.push(piece);
        continue;
      }
      const outside = subtractBox(piece, entry.box);
      next.push(...outside);
    }
    pieces = next;
    if (pieces.length === 0) break;
  }

  return pieces
    .filter((piece) => piece.length >= 3)
    .map((piece) =>
      piece.map((v) => {
        const c = cloneVertex(v);
        c.p.applyMatrix4(cut.toMesh);
        return c;
      }),
    );
}

function clipGeometryToCuts(
  mesh: THREE.Mesh,
  geometry: THREE.BufferGeometry,
  cutSets: CutSet[],
): THREE.BufferGeometry | null {
  const pos = geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
  if (!pos) return null;
  const normal = geometry.getAttribute("normal") as THREE.BufferAttribute | undefined;
  const uv = geometry.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const index = geometry.getIndex();

  const meshWorld = mesh.matrixWorld;
  const localCuts: LocalCutSet[] = cutSets.map((cs) => ({
    ...cs,
    toHouse: new THREE.Matrix4().multiplyMatrices(cs.invHouseMatrix, meshWorld),
    toMesh: new THREE.Matrix4().multiplyMatrices(
      new THREE.Matrix4().copy(meshWorld).invert(),
      cs.houseMatrix,
    ),
  }));

  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  const outPos: number[] = [];
  const outNormal: number[] = [];
  const outUv: number[] = [];
  let modified = false;

  const worldA = new THREE.Vector3();
  const worldB = new THREE.Vector3();
  const worldC = new THREE.Vector3();
  const triBox = new THREE.Box3();

  const makeVertex = (idx: number): PolyVertex => ({
    p: new THREE.Vector3().fromBufferAttribute(pos, idx),
    n: normal ? [normal.getX(idx), normal.getY(idx), normal.getZ(idx)] : [0, 1, 0],
    uv: uv ? [uv.getX(idx), uv.getY(idx)] : [0, 0],
  });

  const emitVertex = (v: PolyVertex) => {
    outPos.push(v.p.x, v.p.y, v.p.z);
    if (normal) outNormal.push(v.n[0], v.n[1], v.n[2]);
    if (uv) outUv.push(v.uv[0], v.uv[1]);
  };

  const emitTriangle = (a: PolyVertex, b: PolyVertex, c: PolyVertex) => {
    const ab = b.p.clone().sub(a.p);
    const ac = c.p.clone().sub(a.p);
    const cross = ab.cross(ac);
    if (cross.lengthSq() < 1e-16) return;
    emitVertex(a);
    emitVertex(b);
    emitVertex(c);
  };

  for (let t = 0; t < triCount; t += 1) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;

    const va = makeVertex(i0);
    const vb = makeVertex(i1);
    const vc = makeVertex(i2);

    worldA.copy(va.p).applyMatrix4(meshWorld);
    worldB.copy(vb.p).applyMatrix4(meshWorld);
    worldC.copy(vc.p).applyMatrix4(meshWorld);
    triBox.min.set(
      Math.min(worldA.x, worldB.x, worldC.x),
      Math.min(worldA.y, worldB.y, worldC.y),
      Math.min(worldA.z, worldB.z, worldC.z),
    );
    triBox.max.set(
      Math.max(worldA.x, worldB.x, worldC.x),
      Math.max(worldA.y, worldB.y, worldC.y),
      Math.max(worldA.z, worldB.z, worldC.z),
    );

    const hits = localCuts.filter((cut) =>
      cut.boxes.some((entry) => triBox.intersectsBox(entry.worldBox)),
    );
    if (hits.length === 0) {
      emitTriangle(va, vb, vc);
      continue;
    }

    modified = true;
    let pieces: Poly[] = [[va, vb, vc]];
    for (const cut of hits) {
      const next: Poly[] = [];
      for (const piece of pieces) next.push(...clipPolyByHouse(piece, cut));
      pieces = next;
      if (pieces.length === 0) break;
    }
    for (const piece of pieces) {
      for (let i = 1; i < piece.length - 1; i += 1) {
        emitTriangle(piece[0], piece[i], piece[i + 1]);
      }
    }
  }

  if (!modified) return null;

  const next = new THREE.BufferGeometry();
  next.setAttribute("position", new THREE.Float32BufferAttribute(outPos, 3));
  if (normal) next.setAttribute("normal", new THREE.Float32BufferAttribute(outNormal, 3));
  if (uv) next.setAttribute("uv", new THREE.Float32BufferAttribute(outUv, 2));
  next.computeBoundingBox();
  next.computeBoundingSphere();
  return next;
}

/**
 * Cut doorway / room openings out of the building meshes once per scene.
 * Safe to call on every render: processed meshes remember their signature.
 */
export function prepareBuildingGeometry(scene: THREE.Object3D): void {
  const cutSets = buildCutSets();
  if (cutSets.length === 0) return;
  const signature = JSON.stringify(
    cutSets.map((cs) => ({ id: cs.id, boxes: cs.boxes.map((entry) => entry.box) })),
  );

  scene.updateMatrixWorld(true);

  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if (!mesh.geometry.getAttribute("position")) return;
    if (mesh.userData.__portalCutSig === signature) return;

    const original: THREE.BufferGeometry =
      (mesh.userData.__portalOriginalGeometry as THREE.BufferGeometry | undefined) ?? mesh.geometry;
    mesh.userData.__portalOriginalGeometry = original;

    if (!original.boundingBox) original.computeBoundingBox();
    const meshWorldBox = original.boundingBox
      ? original.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
      : null;
    const relevant = meshWorldBox
      ? cutSets.filter((cs) => cs.boxes.some((entry) => meshWorldBox.intersectsBox(entry.worldBox)))
      : [];

    if (relevant.length === 0) {
      if (mesh.geometry !== original) mesh.geometry = original;
      mesh.userData.__portalCutSig = signature;
      return;
    }

    const clipped = clipGeometryToCuts(mesh, original, relevant);
    if (!clipped) {
      if (mesh.geometry !== original) mesh.geometry = original;
    } else {
      if (mesh.geometry !== original) mesh.geometry.dispose();
      mesh.geometry = clipped;
    }
    mesh.userData.__portalCutSig = signature;
  });
}
