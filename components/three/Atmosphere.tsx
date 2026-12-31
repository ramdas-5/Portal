"use client";

import { Stars } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { WORLD } from "@/data/world";
import { playerRuntime } from "@/lib/runtime";

/* ------------------------------------------------------------------ */
/*  Atmosphere: twilight sky dome, stars, low golden sun, fog.         */
/*  All geometry here is procedural atmosphere — the island and its    */
/*  materials are left untouched.                                      */
/* ------------------------------------------------------------------ */

const sunDirection = new THREE.Vector3(-0.45, 0.62, 0.55).normalize();

const SKY_VERTEX = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vDirection = normalize(worldPosition.xyz - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT = /* glsl */ `
  uniform vec3 uTop;
  uniform vec3 uMid;
  uniform vec3 uHorizon;
  uniform vec3 uGlow;
  uniform vec3 uSunDir;
  varying vec3 vDirection;

  void main() {
    vec3 dir = normalize(vDirection);
    float h = dir.y;

    vec3 color = mix(uHorizon, uMid, smoothstep(-0.02, 0.26, h));
    color = mix(color, uTop, smoothstep(0.18, 0.72, h));

    // Warm afterglow hugging the horizon on the sun side.
    float horizonBand = exp(-abs(h - 0.035) * 13.0);
    float sunSide = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);
    color += uGlow * horizonBand * (0.18 + 0.55 * pow(sunSide, 2.5));

    // Soft glow around the sun itself.
    float sun = max(dot(dir, normalize(uSunDir)), 0.0);
    color += uGlow * (pow(sun, 6.0) * 0.35 + pow(sun, 42.0) * 0.5);

    // Below the horizon: deep void.
    color = mix(uTop * 0.55, color, smoothstep(-0.35, -0.02, h));

    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeGlowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
  gradient.addColorStop(0.12, "rgba(255, 244, 224, 0.98)");
  gradient.addColorStop(0.2, "rgba(255, 214, 170, 0.55)");
  gradient.addColorStop(0.42, "rgba(255, 170, 120, 0.16)");
  gradient.addColorStop(1, "rgba(255, 150, 100, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function SkyDome() {
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color("#03050f") },
      uMid: { value: new THREE.Color("#0b1736") },
      uHorizon: { value: new THREE.Color("#3a2a60") },
      uGlow: { value: new THREE.Color("#ff9860") },
      uSunDir: { value: sunDirection.clone() },
    }),
    [],
  );

  return (
    <mesh position={[10, 0, -36]} renderOrder={-100} frustumCulled={false}>
      <sphereGeometry args={[760, 48, 24]} />
      <shaderMaterial
        vertexShader={SKY_VERTEX}
        fragmentShader={SKY_FRAGMENT}
        uniforms={uniforms}
        side={THREE.BackSide}
        depthWrite={false}
        depthTest={false}
        fog={false}
        toneMapped
      />
    </mesh>
  );
}

function SunSprite() {
  const texture = useMemo(() => makeGlowTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const position = useMemo(() => sunDirection.clone().multiplyScalar(640), []);

  return (
    <sprite position={position} scale={[150, 150, 1]} renderOrder={-95}>
      <spriteMaterial
        map={texture}
        color="#ffd9b8"
        transparent
        opacity={0.95}
        depthWrite={false}
        depthTest={false}
        fog={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </sprite>
  );
}

function KeyLight() {
  const lightRef = useRef<THREE.DirectionalLight>(null);
  const targetRef = useRef<THREE.Object3D>(null);

  useEffect(() => {
    const light = lightRef.current;
    const target = targetRef.current;
    if (!light || !target) return;
    light.target = target;
    return () => {
      light.target = new THREE.Object3D();
    };
  }, []);

  useFrame(() => {
    const light = lightRef.current;
    const target = targetRef.current;
    if (!light || !target) return;

    // The shadow frustum follows the player so shadows stay crisp across the
    // whole island without needing a huge shadow map.
    const px = playerRuntime.ready ? playerRuntime.x : WORLD.spawn.position[0];
    const py = playerRuntime.ready ? playerRuntime.y : WORLD.spawn.position[1];
    const pz = playerRuntime.ready ? playerRuntime.z : WORLD.spawn.position[2];

    target.position.set(px, py, pz);
    target.updateMatrixWorld();
    light.position.set(
      px + sunDirection.x * 110,
      py + sunDirection.y * 110,
      pz + sunDirection.z * 110,
    );
  });

  return (
    <>
      <directionalLight
        ref={lightRef}
        castShadow
        color="#ffd4a8"
        intensity={3.0}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-44}
        shadow-camera-right={44}
        shadow-camera-top={44}
        shadow-camera-bottom={-44}
        shadow-camera-near={1}
        shadow-camera-far={280}
        shadow-bias={-0.0005}
        shadow-normalBias={0.7}
      />
      <object3D ref={targetRef} />
    </>
  );
}

export function Atmosphere() {
  return (
    <>
      <SkyDome />
      <SunSprite />
      <Stars
        radius={420}
        depth={90}
        count={2200}
        factor={6}
        saturation={0}
        fade
        speed={0.5}
      />

      <fogExp2 attach="fog" args={["#0b1226", 0.0022]} />

      <hemisphereLight args={["#93adff", "#2a1d3f", 0.95]} />
      <KeyLight />
      <directionalLight position={[80, 46, -90]} intensity={0.55} color="#7f9dff" />
    </>
  );
}
