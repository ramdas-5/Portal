"use client";

import { Canvas, useLoader } from "@react-three/fiber";
import { useGLTF, useTexture } from "@react-three/drei";
import { Physics } from "@react-three/rapier";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CHARACTERS, FURNITURE, PETS } from "@/data/assets";
import { HOUSES } from "@/data/houses";
import { generateFurnitureLayout } from "@/lib/houseLayout";
import { WORLD, characterModels, characterSkins } from "@/data/world";
import { Atmosphere } from "@/components/three/Atmosphere";
import { Building } from "@/components/three/Building";
import { CameraRig } from "@/components/three/CameraRig";
import { DebugBridge } from "@/components/three/DebugBridge";
import { Houses } from "@/components/three/Houses";
import { InteractionMarkers } from "@/components/three/InteractionMarkers";
import { JumpPads } from "@/components/three/JumpPads";
import { NavGridBuilder } from "@/components/three/NavGridBuilder";
import { NpcCharacters } from "@/components/three/NpcCharacters";
import { PlayerController } from "@/components/three/PlayerController";
import { usePortalStore } from "@/store/usePortalStore";

const WORLD_ANIMATION_URLS = [
  "/models/character/idle.glb",
  "/models/character/walk.glb",
  "/models/character/run.glb",
  "/models/character/jump.glb",
];

/**
 * Preloads every asset the experience needs before the welcome screen opens,
 * so the island never pops in piece by piece. These calls share the loader
 * cache with Building / PlayerController, so nothing is downloaded twice.
 */
function AssetGate() {
  useGLTF(WORLD.buildingUrl);
  useGLTF(CHARACTERS[0].modelUrl);
  useTexture("/models/character/skin.png");
  useLoader(GLTFLoader, WORLD_ANIMATION_URLS);
  const setAssetsReady = usePortalStore((state) => state.setAssetsReady);

  const warmUrls = useMemo(() => {
    const urls = new Set<string>();
    for (const character of CHARACTERS) urls.add(character.modelUrl);
    for (const pet of PETS) urls.add(pet.modelUrl);
    for (const house of HOUSES) {
      for (const placement of generateFurnitureLayout(house)) {
        const asset = FURNITURE[placement.assetId];
        if (asset) urls.add(asset.modelUrl);
      }
    }
    return [...urls];
  }, []);

  useEffect(() => {
    setAssetsReady();
    for (const option of characterModels) useGLTF.preload(option.url);
    for (const option of characterSkins) useTexture.preload(option.url);
    for (const url of warmUrls) useGLTF.preload(url);
  }, [setAssetsReady, warmUrls]);

  return null;
}

function Scene({ frozen, showMarkers }: { frozen: boolean; showMarkers: boolean }) {
  return (
    <>
      <Atmosphere />

      <Physics timeStep="vary" paused={frozen} gravity={[0, 0, 0]}>
        <Suspense fallback={null}>
          <Building />
          <AssetGate />
        </Suspense>
        <Suspense fallback={null}>
          <PlayerController />
        </Suspense>
        <Suspense fallback={null}>
          <Houses />
          <JumpPads />
        </Suspense>
        <NavGridBuilder />
        {showMarkers && (
          <Suspense fallback={null}>
            <NpcCharacters />
          </Suspense>
        )}
        <CameraRig />
        <DebugBridge />
      </Physics>

      {showMarkers && (
        <Suspense fallback={null}>
          <InteractionMarkers />
        </Suspense>
      )}
    </>
  );
}

export default function PortalCanvas() {
  const phase = usePortalStore((state) => state.phase);
  const activePanel = usePortalStore((state) => state.activePanel);
  const isPaused = usePortalStore((state) => state.isPaused);
  const isQuickNavOpen = usePortalStore((state) => state.isQuickNavOpen);
  const activeNpcId = usePortalStore((state) => state.activeNpcId);
  // Simulation freezes whenever a modal is open or we are still on the title screen.
  const frozen =
    phase !== "playing" || activePanel !== null || activeNpcId !== null || isPaused || isQuickNavOpen;
  // Optional low-fidelity mode (?lowfx=1) for automated QA on machines without a GPU.
  const lowFx =
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("lowfx") === "1";

  return (
    <Canvas
      shadows={!lowFx}
      dpr={lowFx ? 0.6 : [1, 1.75]}
      gl={{
        antialias: !lowFx,
        alpha: false,
        stencil: false,
        powerPreference: "high-performance",
      }}
      camera={{
        fov: WORLD.camera.fov,
        near: WORLD.camera.near,
        far: WORLD.camera.far,
        position: [128, 66, 86],
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
    >
      <Scene frozen={frozen} showMarkers={phase !== "loading"} />
    </Canvas>
  );
}
