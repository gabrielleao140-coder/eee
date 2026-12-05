import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type * as THREE from "three";
import { runtime } from "./runtime";

export function CleaningView({ index }: { index: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const c = runtime.game?.players[index]?.cleaning;
    const o = ref.current;
    if (!o) return;
    o.visible = Boolean(c);
    if (c) {
      o.position.z = Math.sin(c.progress * Math.PI * 6) * 0.18;
      o.rotation.x = Math.sin(c.progress * Math.PI * 6) * 0.12;
    }
  });
  return (
    <group ref={ref} visible={false}>
      <group position={[0.18, 0.53, 0.56]} rotation-x={-0.65}>
        <mesh castShadow>
          <cylinderGeometry args={[0.022, 0.025, 1.3, 8]} />
          <meshStandardMaterial color="#ac783e" roughness={0.85} />
        </mesh>
      </group>
      <mesh castShadow position={[0.18, 0.035, 0.96]} scale={[1, 0.2, 0.65]}>
        <sphereGeometry args={[0.27, 12, 8]} />
        <meshStandardMaterial color="#f1e6d0" roughness={1} />
      </mesh>
      {[-0.18, -0.09, 0, 0.09, 0.18].map((x) => (
        <mesh key={x} position={[x + 0.18, 0.026, 1.06]}>
          <boxGeometry args={[0.065, 0.035, 0.22]} />
          <meshStandardMaterial color="#e8d3a0" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
