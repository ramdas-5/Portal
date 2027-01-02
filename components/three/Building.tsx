"use client";

import { useGLTF } from "@react-three/drei";
import { useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { RigidBody, TrimeshCollider } from "@react-three/rapier";
import * as THREE from "three";
import { WORLD } from "@/data/world";
import { prepareBuildingGeometry } from "@/lib/buildingCuts";

const EXCLUDED_FROM_COLLISION = new Set(WORLD.collisionExcludeNodes);

interface CollisionGeometry {
  vertices: Float32Array;
  indices: Uint32Array;
  triangles: number;
}

/**
 * The visible building keeps its original meshes, transforms and materials.
 * Physics gets a separate, simplified trimesh made only of the solid parts
 * (foliage canopies and thin translucent overlays are skipped so they never
 * trap the player or create invisible floors).
 */
function buildCollisionGeometry(root: THREE.Object3D): CollisionGeometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  let offset = 0;
  let triangles = 0;
  const v = new THREE.Vector3();

  root.updateMatrixWorld(true);
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || EXCLUDED_FROM_COLLISION.has(mesh.name)) return;

    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute("position");
    if (!position) return;

    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      vertices.push(v.x, v.y, v.z);
    }

    const index = geometry.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i += 1) indices.push(offset + index.getX(i));
      triangles += index.count / 3;
    } else {
      for (let i = 0; i < position.count; i += 1) indices.push(offset + i);
      triangles += position.count / 3;
    }
    offset += position.count;
  });

  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
    triangles: Math.round(triangles),
  };
}

export function Building() {
  const gltf = useGLTF(WORLD.buildingUrl);
  const gl = useThree((state) => state.gl);
  const scene = gltf.scene;

  const collision = useMemo(() => {
    // Cut the real-house doorways/room cavity out of both the visible map
    // meshes and the physics trimesh before it is handed to Rapier.
    prepareBuildingGeometry(scene);
    return buildCollisionGeometry(scene);
  }, [scene]);

  useLayoutEffect(() => {
    const maxAnisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());

    scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;

      const materials = (
        Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      ) as THREE.MeshStandardMaterial[];
      // Materials flagged BLEND in the GLB are foliage, fences or mist decals:
      // they receive shadows but must not cast solid blobs onto the ground.
      const isTransparent = materials.some((material) => material.transparent);

      mesh.castShadow = !isTransparent;
      mesh.receiveShadow = true;

      for (const material of materials) {
        if (material.map) {
          material.map.anisotropy = maxAnisotropy;
          material.map.needsUpdate = true;
        }
        material.envMapIntensity = 0.65;
      }
    });
  }, [scene, gl]);

  return (
    <>
      <primitive object={scene} />
      <RigidBody
        type="fixed"
        colliders={false}
        name="skyloft-collision"
        userData={{ kind: "building" }}
      >
        <TrimeshCollider
          args={[collision.vertices, collision.indices]}
          friction={1}
          restitution={0}
        />
      </RigidBody>
    </>
  );
}
