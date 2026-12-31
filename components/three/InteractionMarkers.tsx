"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { sectionMeta } from "@/data/portfolio";
import { interactions } from "@/data/world";
import type { InteractionPoint } from "@/types";
import { inputRuntime } from "@/lib/runtime";
import { pad2 } from "@/lib/utils";
import { usePortalStore } from "@/store/usePortalStore";

/* ------------------------------------------------------------------ */
/*  3D holographic beacons                                             */
/*                                                                     */
/*  The building model has no interiors, so each portfolio section is  */
/*  anchored to a real landmark on the island by one of these glowing  */
/*  markers: ground ring, light pillar, floating crystal and a label.  */
/* ------------------------------------------------------------------ */

function makeLabelTexture(point: InteractionPoint): THREE.CanvasTexture {
  const accent = sectionMeta[point.section].accent;
  const width = 768;
  const height = 200;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  // Glass pill background.
  const radius = 44;
  const x = 8;
  const y = 10;
  const w = width - 16;
  const h = height - 20;
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
  ctx.fillStyle = "rgba(4, 9, 22, 0.82)";
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.85;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Accent bar.
  ctx.fillStyle = accent;
  ctx.fillRect(44, 48, 8, 104);

  // Line 1 — section index + title.
  ctx.textBaseline = "middle";
  ctx.font = "600 30px 'JetBrains Mono', ui-monospace, monospace";
  ctx.fillStyle = accent;
  const meta = sectionMeta[point.section];
  ctx.fillText(`${pad2(meta.index)} / ${meta.title.toUpperCase()}`, 76, 64);

  // Line 2 — landmark name.
  ctx.font = "600 50px 'Sora', 'Segoe UI', sans-serif";
  ctx.fillStyle = "#f8fafc";
  ctx.fillText(point.landmark, 76, 126);

  // Small beacon glyph on the right.
  ctx.strokeStyle = accent;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(width - 88, height / 2, 24, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width - 88, height / 2, 8, 0, Math.PI * 2);
  ctx.fillStyle = accent;
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeBeamTexture(color: string): THREE.CanvasTexture {
  const width = 128;
  const height = 512;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const c = new THREE.Color(color);

  // Vertical light pillar: bright core at the base fading out toward the top.
  const vertical = ctx.createLinearGradient(0, height, 0, 0);
  vertical.addColorStop(0, `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, 0.0)`);
  vertical.addColorStop(0.08, `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, 0.5)`);
  vertical.addColorStop(0.55, `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, 0.16)`);
  vertical.addColorStop(1, `rgba(${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}, 0.0)`);
  ctx.fillStyle = vertical;
  ctx.fillRect(0, 0, width, height);

  // Horizontal falloff so the pillar has soft edges.
  const horizontal = ctx.createLinearGradient(0, 0, width, 0);
  horizontal.addColorStop(0, "rgba(0, 0, 0, 1)");
  horizontal.addColorStop(0.3, "rgba(0, 0, 0, 0.2)");
  horizontal.addColorStop(0.5, "rgba(0, 0, 0, 0)");
  horizontal.addColorStop(0.7, "rgba(0, 0, 0, 0.2)");
  horizontal.addColorStop(1, "rgba(0, 0, 0, 1)");
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = horizontal;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function makeHaloTexture(color: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = new THREE.Color(color);
  const rgb = `${Math.round(c.r * 255)}, ${Math.round(c.g * 255)}, ${Math.round(c.b * 255)}`;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${rgb}, 0.55)`);
  gradient.addColorStop(0.35, `rgba(${rgb}, 0.22)`);
  gradient.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function Marker({ point, active }: { point: InteractionPoint; active: boolean }) {
  const meta = sectionMeta[point.section];
  const accent = meta.accent;
  const gl = useThree((state) => state.gl);
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringOuterRef = useRef<THREE.Mesh>(null);
  const crystalGroupRef = useRef<THREE.Group>(null);
  const crystalRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Sprite>(null);
  const haloRef = useRef<THREE.Sprite>(null);
  const labelRef = useRef<THREE.Sprite>(null);
  const labelFade = useRef(0.85);
  const phaseOffset = useMemo(() => point.position[0] * 0.13 + point.position[2] * 0.07, [point]);

  const textures = useMemo(
    () => ({
      label: makeLabelTexture(point),
      beam: makeBeamTexture(accent),
      halo: makeHaloTexture(accent),
    }),
    [point, accent],
  );

  useEffect(
    () => () => {
      textures.label.dispose();
      textures.beam.dispose();
      textures.halo.dispose();
    },
    [textures],
  );

  const grow = useRef(0);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime + phaseOffset;
    grow.current += ((active ? 1 : 0) - grow.current) * (1 - Math.exp(-7 * Math.min(delta, 0.05)));
    const g = grow.current;

    if (crystalRef.current) {
      crystalRef.current.rotation.x = Math.sin(t * 0.6) * 0.25;
    }
    if (crystalGroupRef.current) {
      crystalGroupRef.current.rotation.y = t * 0.9;
      crystalGroupRef.current.position.y = 3.9 + Math.sin(t * 1.6) * 0.35 + g * 0.45;
      crystalGroupRef.current.scale.setScalar(1 + g * 0.32);
    }
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 2.2) * 0.06 + g * 0.08;
      ringRef.current.scale.setScalar(pulse);
    }
    if (ringOuterRef.current) {
      const cycle = (t * 0.42) % 1;
      const s = 1 + cycle * 1.4 + g * 0.2;
      ringOuterRef.current.scale.setScalar(s);
      const material = ringOuterRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = (1 - cycle) * (0.32 + g * 0.3);
    }
    if (beamRef.current) {
      const material = beamRef.current.material as THREE.SpriteMaterial;
      material.opacity = 0.42 + g * 0.35 + Math.sin(t * 1.8) * 0.05;
      beamRef.current.scale.x = 3.0 + g * 1.2;
    }
    if (haloRef.current) {
      const material = haloRef.current.material as THREE.SpriteMaterial;
      material.opacity = 0.3 + g * 0.25;
    }
    if (labelRef.current) {
      // Once the player is close enough to interact, the HUD prompt takes over,
      // so the floating world label gracefully fades out instead of filling the view.
      const targetOpacity = active ? 0 : 0.85;
      labelFade.current +=
        (targetOpacity - labelFade.current) * (1 - Math.exp(-8 * Math.min(delta, 0.05)));
      const material = labelRef.current.material as THREE.SpriteMaterial;
      material.opacity = labelFade.current;
      labelRef.current.visible = labelFade.current > 0.02;
      labelRef.current.position.y = 9.2 + Math.sin(t * 1.2) * 0.16;
      labelRef.current.scale.set(7.4, 1.93, 1);
    }
  });

  const handleClick = (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    // While the mouse is captured there is no cursor to aim at a beacon; use E instead.
    if (document.pointerLockElement) return;
    const store = usePortalStore.getState();
    if (store.phase !== "playing") return;
    if (store.nearestInteractionId === point.id) {
      store.openPanel(point.section);
    }
  };

  const setHover = (hover: boolean) => {
    // Lets the camera rig know a click here should open the beacon instead of capturing the mouse.
    inputRuntime.hoveringInteractable = hover;
    if (document.pointerLockElement) return;
    const store = usePortalStore.getState();
    const canInteract =
      store.phase === "playing" &&
      store.activePanel === null &&
      !store.isPaused &&
      !store.isQuickNavOpen;
    gl.domElement.style.cursor = hover && canInteract ? "pointer" : canInteract ? "grab" : "default";
  };

  return (
    <group ref={groupRef} position={point.position}>
      {/* soft coloured glow pooled on the ground */}
      <sprite ref={haloRef} position={[0, 0.25, 0]} scale={[13, 13, 1]} renderOrder={2}>
        <spriteMaterial
          map={textures.halo}
          transparent
          opacity={0.34}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>

      {/* solid inner ring */}
      <mesh
        ref={ringRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.12, 0]}
        onClick={handleClick}
      >
        <ringGeometry args={[1.85, 2.2, 64]} />
        <meshBasicMaterial
          color={accent}
          transparent
          opacity={0.92}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </mesh>

      {/* expanding pulse ring */}
      <mesh
        ref={ringOuterRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.1, 0]}
        raycast={() => null}
      >
        <ringGeometry args={[1.85, 2.02, 64]} />
        <meshBasicMaterial
          color={accent}
          transparent
          opacity={0.3}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </mesh>

      {/* crescent detail on the ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.11, 0]} raycast={() => null}>
        <ringGeometry args={[0.65, 0.78, 48]} />
        <meshBasicMaterial
          color={accent}
          transparent
          opacity={0.55}
          side={THREE.DoubleSide}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </mesh>

      {/* light pillar */}
      <sprite ref={beamRef} position={[0, 8.5, 0]} scale={[3, 17, 1]} renderOrder={3}>
        <spriteMaterial
          map={textures.beam}
          transparent
          opacity={0.5}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          fog={false}
        />
      </sprite>

      {/* floating crystal + wire shell */}
      <group ref={crystalGroupRef} position={[0, 3.9, 0]}>
        <mesh
          ref={crystalRef}
          onClick={handleClick}
          onPointerOver={() => setHover(true)}
          onPointerOut={() => setHover(false)}
        >
          <octahedronGeometry args={[0.62, 0]} />
          <meshStandardMaterial
            color={accent}
            emissive={accent}
            emissiveIntensity={2.4}
            roughness={0.18}
            metalness={0.1}
            toneMapped={false}
          />
        </mesh>
        <mesh raycast={() => null}>
          <octahedronGeometry args={[1.02, 0]} />
          <meshBasicMaterial
            color={accent}
            wireframe
            transparent
            opacity={0.35}
            toneMapped={false}
            fog={false}
          />
        </mesh>
      </group>

      {/* floating label (fades away once the beacon is in interaction range) */}
      <sprite ref={labelRef} position={[0, 9.2, 0]} scale={[7.4, 1.93, 1]} renderOrder={5}>
        <spriteMaterial
          map={textures.label}
          transparent
          opacity={0.85}
          depthWrite={false}
          depthTest
          toneMapped={false}
          fog={false}
        />
      </sprite>
    </group>
  );
}

export function InteractionMarkers() {
  const nearestId = usePortalStore((state) => state.nearestInteractionId);
  return (
    <>
      {interactions.map((point) => (
        <Marker key={point.id} point={point} active={nearestId === point.id} />
      ))}
    </>
  );
}
