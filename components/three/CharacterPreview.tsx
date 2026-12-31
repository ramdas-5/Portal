"use client";

import { OrbitControls, useGLTF, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ASSET_PATHS, type CharacterDefinition } from "@/data/assets";

/* ------------------------------------------------------------------ */
/*  Rotatable 3D character preview used by the character selector.     */
/* ------------------------------------------------------------------ */

function PreviewModel({ def, skinUrl }: { def: CharacterDefinition; skinUrl: string }) {
  const gltf = useGLTF(def.modelUrl);
  const skinTexture = useTexture(skinUrl);
  const idleGltf = useLoader(GLTFLoader, ASSET_PATHS.protagonistAnimations.idle) as GLTF;

  const { visual, mixer, action } = useMemo(() => {
    const root = cloneSkeleton(gltf.scene);
    root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(root);
    const rawHeight = Math.max(0.001, bounds.max.y - bounds.min.y);
    // Preview at a consistent display height so details are easy to inspect.
    const scale = 2.0 / rawHeight;

    if (def.usesSkins) {
      skinTexture.colorSpace = THREE.SRGBColorSpace;
      skinTexture.needsUpdate = true;
    }

    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const source = (
        Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
      ) as THREE.MeshStandardMaterial;
      const material = source.clone();
      if (def.usesSkins) {
        material.map = skinTexture;
        material.color.set("#ffffff");
      }
      if (material.map) material.map.colorSpace = THREE.SRGBColorSpace;
      material.roughness = 0.66;
      material.metalness = 0.04;
      material.needsUpdate = true;
      mesh.material = material;
    });

    const wrapper = new THREE.Group();
    wrapper.add(root);
    root.scale.setScalar(scale);
    root.position.y = -bounds.min.y * scale;

    const newMixer = new THREE.AnimationMixer(wrapper);
    let clip: THREE.AnimationClip | null = null;
    if (def.animationMode === "external") {
      clip = idleGltf.animations.length
        ? idleGltf.animations.reduce((longest, c) => (c.duration > longest.duration ? c : longest))
        : null;
    } else {
      const wanted = (def.embeddedAnimations?.idle ?? "idle").toLowerCase();
      clip =
        gltf.animations.find((c) => c.name.toLowerCase() === wanted) ??
        gltf.animations.find((c) => c.name.toLowerCase().includes(wanted)) ??
        null;
    }
    let act: THREE.AnimationAction | null = null;
    if (clip) {
      act = newMixer.clipAction(clip);
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.play();
    }
    return { visual: wrapper, mixer: newMixer, action: act };
  }, [gltf, skinTexture, idleGltf, def]);

  // Start the idle clip on mount (and restart it after React StrictMode's
  // dev-only mount → cleanup → mount cycle, which stops all mixer actions).
  useEffect(() => {
    if (action) {
      action.reset().setEffectiveWeight(1).play();
    }
    return () => {
      mixer.stopAllAction();
    };
  }, [mixer, action]);

  useFrame((_, delta) => {
    mixer.update(Math.min(delta, 0.05));
  });

  return <primitive object={visual} />;
}

function Spinner() {
  return (
    <mesh position={[0, 1.2, 0]}>
      <torusGeometry args={[0.35, 0.04, 8, 24]} />
      <meshBasicMaterial color="#5ee7ff" />
    </mesh>
  );
}

export function CharacterPreview({
  def,
  skinUrl,
}: {
  def: CharacterDefinition;
  skinUrl: string;
}) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      shadows
      camera={{ fov: 35, position: [0, 1.5, 5.4], near: 0.1, far: 60 }}
      gl={{ antialias: true, alpha: true }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.1;
      }}
    >
      <ambientLight intensity={0.75} />
      <hemisphereLight args={["#dbeafe", "#1e293b", 0.6]} />
      <directionalLight position={[3.5, 6, 4]} intensity={2.2} castShadow />
      <directionalLight position={[-4, 3, -3]} intensity={0.9} color={def.accent} />
      <Suspense fallback={<Spinner />}>
        <PreviewModel key={`${def.id}-${skinUrl}`} def={def} skinUrl={skinUrl} />
      </Suspense>
      {/* display pedestal */}
      <mesh position={[0, -0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[1.15, 48]} />
        <meshStandardMaterial color="#0b1424" roughness={0.6} metalness={0.3} />
      </mesh>
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.16, 1.24, 64]} />
        <meshBasicMaterial color={def.accent} transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <OrbitControls
        makeDefault
        target={[0, 1.0, 0]}
        enablePan={false}
        enableZoom
        minDistance={3}
        maxDistance={7.5}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 2 + 0.12}
        autoRotate
        autoRotateSpeed={1.1}
      />
    </Canvas>
  );
}
