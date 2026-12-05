import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef } from "react";
import type * as THREE from "three";
import { useUI } from "../store";
import { runtime } from "./runtime";

/** Procedural forklift (no CC0 forklift model was reachable). Forward = +Z (forks). */
export function ForkliftView() {
  const root = useRef<THREE.Group>(null);
  const cabinFrame = useRef<THREE.Group>(null);
  const mastMatLeft = useRef<THREE.MeshStandardMaterial>(null);
  const mastMatRight = useRef<THREE.MeshStandardMaterial>(null);
  const lastCabin = useRef<boolean | null>(null);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  const forks = useRef<THREE.Group>(null);
  const load = useRef<THREE.Group>(null);

  const applyForViewer = useCallback((viewerIdx: number) => {
    const g = runtime.game;
    const o = root.current;
    if (!g || !o) return;
    const driven = g.level.mode === "warehouse";
    const ui = useUI.getState();
    const online = ui.onlineRole !== null;
    const viewingForklift =
      runtime.splitActive || online
        ? g.logistics.workers[viewerIdx]?.vehicle === "empilhadeira"
        : g.logistics.truck.driver < 0 && g.logistics.forklift.driver >= 0;
    const cabinPref = runtime.splitActive
      ? (ui.forkliftCabins[viewerIdx] ?? true)
      : ui.forkliftCabin;
    const inCabin = driven && viewingForklift && cabinPref;
    if (cabinFrame.current) cabinFrame.current.visible = !inCabin;
    if (lastCabin.current !== inCabin) {
      lastCabin.current = inCabin;
      for (const m of [mastMatLeft.current, mastMatRight.current]) {
        if (!m) continue;
        m.transparent = inCabin;
        m.opacity = inCabin ? 0.25 : 1;
        m.depthWrite = !inCabin;
        m.needsUpdate = true;
      }
    }
  }, []);

  useEffect(() => {
    runtime.viewportHooks.add(applyForViewer);
    return () => {
      runtime.viewportHooks.delete(applyForViewer);
    };
  }, [applyForViewer]);

  useFrame(() => {
    const g = runtime.game;
    const o = root.current;
    if (!g || !o) return;
    const driven = g.level.mode === "warehouse";
    const f = driven ? g.logistics.forklift : g.forklift;
    o.visible = true;
    o.position.set(f.x, 0, f.z);
    o.rotation.y = f.heading;

    if (!runtime.splitActive) {
      applyForViewer(useUI.getState().viewPlayer);
    }

    if (forks.current)
      forks.current.position.y = driven ? g.logistics.forklift.forkHeight - 0.16 : 0;
    if (load.current) load.current.visible = !driven;
    const on = Math.sin(g.time * 9) > 0;
    if (beacon.current) beacon.current.emissiveIntensity = on ? 3 : 0.3;
  });
  const body = "#f2b705";
  const dark = "#25292d";
  return (
    <group ref={root}>
      {/* chassis */}
      <mesh castShadow position={[0, 0.32, -0.05]}>
        <boxGeometry args={[0.66, 0.36, 0.8]} />
        <meshStandardMaterial color={body} roughness={0.35} metalness={0.2} />
      </mesh>
      {/* counterweight */}
      <mesh castShadow position={[0, 0.36, -0.45]}>
        <boxGeometry args={[0.68, 0.46, 0.2]} />
        <meshStandardMaterial color={dark} roughness={0.6} metalness={0.4} />
      </mesh>
      {/* seat */}
      <mesh position={[0, 0.6, -0.15]}>
        <boxGeometry args={[0.36, 0.14, 0.3]} />
        <meshStandardMaterial color={dark} roughness={0.8} />
      </mesh>
      {/* teto e pilares ocultos na visão em cabine para liberar o para-brisa */}
      <group ref={cabinFrame}>
        {(
          [
            [-0.29, -0.35],
            [0.29, -0.35],
            [-0.29, 0.2],
            [0.29, 0.2],
          ] as const
        ).map(([x, z], i) => (
          <mesh key={i} position={[x, 0.85, z]}>
            <boxGeometry args={[0.05, 0.75, 0.05]} />
            <meshStandardMaterial color={dark} roughness={0.5} metalness={0.5} />
          </mesh>
        ))}
        <mesh castShadow position={[0, 1.23, -0.07]}>
          <boxGeometry args={[0.66, 0.05, 0.64]} />
          <meshStandardMaterial color={body} roughness={0.35} metalness={0.2} />
        </mesh>
        {/* beacon */}
        <mesh position={[0, 1.32, -0.25]}>
          <cylinderGeometry args={[0.07, 0.08, 0.12, 12]} />
          <meshStandardMaterial
            ref={beacon}
            color="#ff8a1f"
            emissive="#ff7a00"
            emissiveIntensity={2}
          />
        </mesh>
      </group>
      {/* mastro (semitransparente em cabine) */}
      <mesh castShadow position={[-0.22, 0.75, 0.4]}>
        <boxGeometry args={[0.06, 1.4, 0.06]} />
        <meshStandardMaterial ref={mastMatLeft} color={dark} roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh castShadow position={[0.22, 0.75, 0.4]}>
        <boxGeometry args={[0.06, 1.4, 0.06]} />
        <meshStandardMaterial ref={mastMatRight} color={dark} roughness={0.4} metalness={0.6} />
      </mesh>
      {/* garfos e porta-garfos móveis */}
      <group ref={forks}>
        <mesh position={[0, 0.22, 0.43]}>
          <boxGeometry args={[0.5, 0.12, 0.04]} />
          <meshStandardMaterial color="#464d54" roughness={0.4} metalness={0.7} />
        </mesh>
        {[-0.15, 0.15].map((x) => (
          <mesh key={x} position={[x, 0.16, 0.7]}>
            <boxGeometry args={[0.07, 0.04, 0.6]} />
            <meshStandardMaterial color="#9aa3a9" roughness={0.3} metalness={0.8} />
          </mesh>
        ))}
      </group>
      {/* A carga real da fase logística é desenhada por LogisticsScene. */}
      <group ref={load} visible={false}>
        <mesh castShadow position={[0, 0.22, 0.7]}>
          <boxGeometry args={[0.6, 0.08, 0.55]} />
          <meshStandardMaterial color="#a0754a" roughness={0.9} />
        </mesh>
        <mesh castShadow position={[0, 0.45, 0.7]}>
          <boxGeometry args={[0.5, 0.38, 0.45]} />
          <meshStandardMaterial color="#c98a4b" roughness={0.85} />
        </mesh>
      </group>
      {/* wheels */}
      {(
        [
          [-0.34, 0.25],
          [0.34, 0.25],
          [-0.34, -0.35],
          [0.34, -0.35],
        ] as const
      ).map(([x, z], i) => (
        <mesh key={i} position={[x, 0.14, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
          <meshStandardMaterial color="#141618" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
