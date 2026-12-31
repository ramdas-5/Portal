"use client";

import { useFrame } from "@react-three/fiber";
import { useRapier } from "@react-three/rapier";
import { useRef } from "react";
import { navGrid } from "@/lib/navigation";
import { playerRuntime } from "@/lib/runtime";

/**
 * Samples the walkable navigation grid against the Rapier world in small
 * chunks so the app never stalls while the navmesh is generated.
 */
export function NavGridBuilder() {
  const { world, rapier } = useRapier();
  const attached = useRef(false);

  useFrame(() => {
    if (navGrid.ready) return;
    // Wait until the player capsule exists so it is excluded from the ray casts.
    if (playerRuntime.colliderHandle === null) return;
    if (!attached.current) {
      // Do not start sampling before the island terrain collider is in the
      // world: fast-loading characters reach this point while the big terrain
      // GLB is still loading, which would mark every cell as empty ground.
      // Probe the spawn point downward; skip capsule colliders (the player).
      const probe = new rapier.Ray({ x: 0, y: 80, z: -8 }, { x: 0, y: -1, z: 0 });
      const hit = world.castRay(
        probe,
        160,
        true,
        undefined,
        undefined,
        undefined,
        undefined,
        (collider) => collider.shape?.type !== 2,
      );
      if (!hit) return;
      navGrid.attach(world, rapier, playerRuntime.colliderHandle);
      attached.current = true;
    }
    navGrid.buildChunk(700);
  });

  return null;
}
