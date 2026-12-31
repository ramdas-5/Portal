"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { JUMP_PADS, type JumpPadDefinition } from "@/data/jumpPads";

/* ------------------------------------------------------------------ */
/*  Jump pad visuals                                                   */
/*  A glowing disc with a pulsing ring and forward chevrons so the     */
/*  launch direction is easy to read. The actual launch is handled as  */
/*  a physics impulse by PlayerController.                             */
/* ------------------------------------------------------------------ */

function Pad({ pad }: { pad: JumpPadDefinition }) {
  const ringRef = useRef<THREE.Mesh>(null);
  const arrowRef = useRef<THREE.Group>(null);
  const yaw = Math.atan2(pad.forward[0], pad.forward[1]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (ringRef.current) {
      const pulse = 1 + Math.sin(t * 3.2 + pad.position[0]) * 0.12;
      ringRef.current.scale.set(pulse, pulse, 1);
    }
    if (arrowRef.current) {
      arrowRef.current.position.y = 0.16 + Math.sin(t * 4) * 0.06;
    }
  });

  return (
    <group position={[pad.position[0], pad.position[1] + 0.02, pad.position[2]]}>
      {/* base plate */}
      <mesh position={[0, 0.03, 0]} receiveShadow>
        <cylinderGeometry args={[pad.radius * 1.15, pad.radius * 1.2, 0.08, 24]} />
        <meshStandardMaterial color="#1b2433" roughness={0.6} metalness={0.4} />
      </mesh>
      {/* glowing pad */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pad.radius * 0.92, 24]} />
        <meshStandardMaterial
          color={pad.color}
          emissive={pad.color}
          emissiveIntensity={1.6}
          roughness={0.4}
        />
      </mesh>
      {/* pulsing ring */}
      <mesh ref={ringRef} position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[pad.radius * 0.95, pad.radius * 1.15, 28]} />
        <meshBasicMaterial color={pad.color} transparent opacity={0.85} toneMapped={false} />
      </mesh>
      {/* upward arrow marker */}
      <group ref={arrowRef} position={[0, 0.16, 0]}>
        <mesh rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.24, 0.36, 4]} />
          <meshBasicMaterial color={pad.color} toneMapped={false} />
        </mesh>
      </group>
      {/* direction chevrons pointing toward the rooftop */}
      <group rotation={[0, yaw, 0]}>
        {[0.35, 0.75].map((offset, i) => (
          <mesh key={i} position={[0, 0.09, offset]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.14, 0.26, 4]} />
            <meshBasicMaterial color={pad.color} transparent opacity={0.85 - i * 0.25} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

export function JumpPads() {
  return (
    <>
      {JUMP_PADS.map((pad) => (
        <Pad key={pad.id} pad={pad} />
      ))}
    </>
  );
}
