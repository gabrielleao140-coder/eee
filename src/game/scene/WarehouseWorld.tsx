import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MODAL_NAMES } from "../levels";
import { useUI } from "../store";
import { MODAL_ORDER } from "../sim/logistics";
import type { TransportModal } from "../sim/types";
import {
  AGV_CONTROL,
  AGV_ROUTE_OPTIONS,
  AISLE_AGV_ROUTES,
  HALL_WALL,
  MODAL_STATIONS,
  SUPPLIER_DOCK,
  TERMINAL_POINT,
  TERMINAL_STAGING,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  YARD,
  type AgvPoint,
} from "../sim/warehouseWorld";
import { MODELS, useFitted } from "./models";
import { concreteTexture, signTexture } from "./textures";
import { runtime } from "./runtime";

export type Part = {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
};

export function Instances({ parts }: { parts: Part[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const color = new THREE.Color();
    parts.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z);
      o.scale.set(p.w, p.h, p.d);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, color.set(p.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, parts.length]} castShadow receiveShadow>
      <boxGeometry />
      <meshStandardMaterial roughness={0.85} />
    </instancedMesh>
  );
}

function WorldSign({
  text,
  color,
  x,
  y = 2.2,
  z,
  width = 3,
}: {
  text: string;
  color: string;
  x: number;
  y?: number;
  z: number;
  width?: number;
}) {
  const texture = useMemo(() => signTexture(text, "#1b2429", color), [text, color]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={[x, y, z]} scale={[width, width / 4, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

export function WarehouseWorld({ splitActive = false }: { splitActive?: boolean }) {
  const texture = useMemo(() => concreteTexture(), []);
  const parts = useMemo(() => {
    const p: Part[] = [];
    const add = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) =>
      p.push({ x, y, z, w, h, d, color });

    const laneX0 = YARD.x0 + 0.8;
    const laneX1 = YARD.x1 + 0.4;
    const laneCenterX = (laneX0 + laneX1) / 2;
    const laneLen = laneX1 - laneX0;

    // Avental externo de concreto junto à fachada panorâmica leste.
    add(
      HALL_WALL.east + 1.15,
      0.008,
      (YARD.z0 + YARD.z1) / 2,
      2.0,
      0.02,
      YARD.z1 - YARD.z0 + 1,
      "#5c6a6d",
    );

    // 1. Pista Aérea (Aeroviário)
    const airZ = MODAL_STATIONS.aeroviario.z;
    add(laneCenterX, 0.015, airZ, laneLen, 0.03, 3.8, "#2c363f");
    // Faixas de cabeceira ("piano keys") no extremo oeste
    for (const off of [-1.2, -0.45, 0.45, 1.2]) {
      add(laneX0 + 0.85, 0.032, airZ + off, 1.2, 0.016, 0.28, "#e6eef2");
    }
    // Linha central tracejada branca
    for (let x = laneX0 + 2.6; x < laneX1 - 0.8; x += 2.0) {
      add(x, 0.032, airZ, 1.05, 0.016, 0.14, "#e6eef2");
    }
    // Balizas laterais da pista aérea
    for (let x = laneX0 + 1; x <= laneX1 - 0.5; x += 2.6) {
      add(x, 0.1, airZ - 1.98, 0.18, 0.16, 0.18, "#3ecf8e");
      add(x, 0.1, airZ + 1.98, 0.18, 0.16, 0.18, "#3ecf8e");
    }
    // Torre/biruta simples da pista aérea
    add(laneX0 + 0.9, 1.1, airZ - 2.45, 0.12, 2.2, 0.12, "#94a3b8");
    add(laneX0 + 1.35, 2.05, airZ - 2.45, 0.82, 0.24, 0.24, "#f97316");

    // 2. Ramal Ferroviário
    const railZ = MODAL_STATIONS.ferroviario.z;
    // Lastro de brita
    add(laneCenterX, 0.016, railZ, laneLen, 0.04, 2.7, "#59534c");
    // Dormentes de madeira
    for (let x = laneX0 + 0.4; x <= laneX1 - 0.3; x += 0.68) {
      add(x, 0.055, railZ, 0.2, 0.07, 1.95, "#6b4d35");
    }
    // Trilhos de aço paralelos
    add(laneCenterX, 0.12, railZ - 0.58, laneLen, 0.08, 0.1, "#9aa7b2");
    add(laneCenterX, 0.12, railZ + 0.58, laneLen, 0.08, 0.1, "#9aa7b2");
    // Plataforma de embarque ferroviário ao norte do ramal
    add(MODAL_STATIONS.ferroviario.x - 0.8, 0.18, railZ - 1.85, 7.6, 0.36, 1.05, "#839299");
    add(MODAL_STATIONS.ferroviario.x - 0.8, 0.37, railZ - 1.36, 7.6, 0.04, 0.1, "#3d8bfd");

    // 3. Pista Rodoviária
    const roadZ = MODAL_STATIONS.rodoviario.z;
    add(laneCenterX, 0.015, roadZ, laneLen, 0.03, 3.8, "#3c454c");
    // Faixa central amarela tracejada
    for (let x = laneX0 + 1.0; x < laneX1 - 0.6; x += 1.9) {
      add(x, 0.032, roadZ, 0.95, 0.016, 0.12, "#f2c230");
    }
    // Bordas brancas da pista
    add(laneCenterX, 0.03, roadZ - 1.78, laneLen, 0.015, 0.08, "#cbd5e1");
    add(laneCenterX, 0.03, roadZ + 1.78, laneLen, 0.015, 0.08, "#cbd5e1");
    // Doca rodoviária com para-choques de borracha
    add(laneX0 + 2.2, 0.22, roadZ - 2.45, 3.6, 0.44, 1.15, "#8c9a9e");
    add(laneX0 + 1.2, 0.32, roadZ - 1.86, 0.35, 0.24, 0.14, "#1e293b");
    add(laneX0 + 3.2, 0.32, roadZ - 1.86, 0.35, 0.24, 0.14, "#1e293b");

    // 4. Cais Marítimo (píer ao norte da bacia de água)
    const seaZ = MODAL_STATIONS.maritimo.z;
    const pierZ = seaZ - 3.0;
    add(laneCenterX, 0.22, pierZ, laneLen, 0.44, 1.85, "#8b989e");
    add(laneCenterX, 0.45, pierZ + 0.86, laneLen, 0.04, 0.14, "#39dacf");
    // Cabeços de amarração e defensas no cais
    for (let x = laneX0 + 1.5; x <= laneX1 - 1.0; x += 3.0) {
      add(x, 0.56, pierZ + 0.55, 0.24, 0.28, 0.24, "#1f2937");
      add(x, 0.26, pierZ + 0.96, 0.65, 0.26, 0.14, "#111827");
    }
    // Guindaste simples de cais (pórtico decorativo fora da passagem)
    add(laneX0 + 2.1, 1.75, pierZ - 0.15, 0.26, 3.1, 0.26, "#f59e0b");
    add(laneX0 + 2.1, 3.25, pierZ + 0.85, 0.24, 0.24, 2.3, "#f59e0b");

    // Cercas externas alinhadas com a grade de colisão (WORLD_WIDTH × WORLD_HEIGHT).
    add((WORLD_WIDTH - 1) / 2, 0.4, WORLD_HEIGHT - 1, WORLD_WIDTH, 0.8, 0.18, "#637f70");
    add(WORLD_WIDTH - 1, 0.4, (WORLD_HEIGHT - 1) / 2, 0.18, 0.8, WORLD_HEIGHT, "#637f70");
    const westOutLen = WORLD_HEIGHT - 1 - HALL_WALL.south;
    add(0, 0.4, HALL_WALL.south + westOutLen / 2, 0.18, 0.8, westOutLen, "#637f70");
    const northOutLen = WORLD_WIDTH - 1 - HALL_WALL.east;
    add(HALL_WALL.east + northOutLen / 2, 0.4, 0, northOutLen, 0.8, 0.18, "#637f70");

    // Circuitos dos AGVs de corredor (tráfego interno)
    for (const route of AISLE_AGV_ROUTES)
      for (let i = 0; i < route.length; i++) {
        const a = route[i];
        const b = route[(i + 1) % route.length];
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.7));
        for (let j = 0; j <= steps; j++)
          add(a.x + (dx * j) / steps, 0.022, a.z + (dz * j) / steps, 0.16, 0.018, 0.16, "#f59e0b");
      }

    // Doca de fornecedor na parede oeste do Recebimento
    add(HALL_WALL.west + 0.05, 0.04, SUPPLIER_DOCK.z, 0.55, 0.06, 6.2, "#f59e0b");
    add(HALL_WALL.west, 2.35, SUPPLIER_DOCK.z, 0.38, 0.45, 6.4, "#f59e0b");

    // Área de embarque do Terminal (4 vagas para paletes do AGV 2)
    for (const slot of TERMINAL_STAGING.slots) {
      add(slot.x, 0.022, slot.z - 0.52, 1.05, 0.02, 0.08, "#3ecf8e");
      add(slot.x, 0.022, slot.z + 0.52, 1.05, 0.02, 0.08, "#3ecf8e");
      add(slot.x - 0.5, 0.022, slot.z, 0.08, 0.02, 1.05, "#3ecf8e");
      add(slot.x + 0.5, 0.022, slot.z, 0.08, 0.02, 1.05, "#3ecf8e");
    }

    return p;
  }, []);

  const waterCenterX = (YARD.x0 + 0.8 + (YARD.x1 + 0.4)) / 2;
  const waterLen = YARD.x1 + 0.4 - (YARD.x0 + 0.8);
  const waterCenterZ = MODAL_STATIONS.maritimo.z + 1.1;

  return (
    <group>
      <mesh
        rotation-x={-Math.PI / 2}
        position={[(WORLD_WIDTH - 1) / 2, -0.045, (WORLD_HEIGHT - 1) / 2]}
        receiveShadow
      >
        <planeGeometry args={[WORLD_WIDTH, WORLD_HEIGHT]} />
        <meshStandardMaterial color="#687c73" map={texture} roughness={1} />
      </mesh>
      {/* Bacia de água do Cais Marítimo */}
      <mesh rotation-x={-Math.PI / 2} position={[waterCenterX, 0.015, waterCenterZ]} receiveShadow>
        <planeGeometry args={[waterLen, 6.4]} />
        <meshStandardMaterial color="#115e78" roughness={0.22} metalness={0.18} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[waterCenterX, 0.032, waterCenterZ]}>
        <planeGeometry args={[waterLen - 0.2, 6.2]} />
        <meshStandardMaterial
          color="#2297b5"
          transparent
          opacity={0.38}
          roughness={0.12}
          metalness={0.25}
          depthWrite={false}
        />
      </mesh>
      <Instances parts={parts} />
      <ModalAreaView />
      <mesh rotation-x={-Math.PI / 2} position={[TERMINAL_STAGING.x, 0.015, TERMINAL_STAGING.z]}>
        <planeGeometry args={[3.1, 4.2]} />
        <meshStandardMaterial color="#3ecf8e" transparent opacity={0.18} />
      </mesh>
      <WorldSign
        text="EMBARQUE · AGV"
        color="#3ecf8e"
        x={TERMINAL_STAGING.x}
        z={TERMINAL_STAGING.z}
        y={2.35}
        width={3.2}
      />
      <DistributionTerminalView splitActive={splitActive} />
      <AgvMagneticTrack />
      <AgvControl splitActive={splitActive} />
      {[0, 1].map((i) => (
        <AgvView key={i} index={i} />
      ))}
      {[0, 1, 2].map((i) => (
        <AisleAgvView key={`aisle-${i}`} index={i} />
      ))}
      <SupplierTruckView />
    </group>
  );
}

const DEPART_TOTAL = 3.2;
const DEPART_OUT = 2.15;

function RoadTruckModel() {
  const fitted = useFitted(MODELS.truck, { footprint: 4.8 });
  const clone = useMemo(() => fitted.object.clone(true), [fitted]);
  return <primitive object={clone} rotation-y={Math.PI / 2} />;
}

function RoadTruckFallback() {
  return (
    <group>
      <mesh castShadow position={[-0.6, 1.0, 0]}>
        <boxGeometry args={[3.1, 1.4, 1.55]} />
        <meshStandardMaterial color="#e5e7eb" roughness={0.55} />
      </mesh>
      <mesh castShadow position={[1.45, 0.82, 0]}>
        <boxGeometry args={[1.1, 1.1, 1.45]} />
        <meshStandardMaterial color="#f2c230" roughness={0.45} />
      </mesh>
    </group>
  );
}

/** Trem de carga feito exclusivamente com primitivas Three.js (locomotiva + 2 vagões). */
function FreightTrainModel() {
  const wheelXs = [-4.6, -3.1, -1.6, -0.1, 1.25, 2.55];
  return (
    <group>
      {/* Locomotiva na ponta leste (+X) */}
      <mesh castShadow position={[1.9, 0.52, 0]}>
        <boxGeometry args={[2.55, 0.24, 1.32]} />
        <meshStandardMaterial color="#1f2937" roughness={0.65} metalness={0.35} />
      </mesh>
      <mesh castShadow position={[2.0, 1.05, 0]}>
        <boxGeometry args={[2.3, 0.88, 1.18]} />
        <meshStandardMaterial color="#2563eb" roughness={0.45} metalness={0.2} />
      </mesh>
      {/* Faixa amarela lateral da locomotiva */}
      <mesh position={[2.0, 0.88, 0]}>
        <boxGeometry args={[2.34, 0.16, 1.22]} />
        <meshStandardMaterial color="#facc15" roughness={0.5} />
      </mesh>
      {/* Cabine elevada com para-brisa */}
      <mesh castShadow position={[1.3, 1.56, 0]}>
        <boxGeometry args={[0.92, 0.52, 1.14]} />
        <meshStandardMaterial color="#1d4ed8" roughness={0.45} />
      </mesh>
      <mesh position={[1.78, 1.58, 0]}>
        <boxGeometry args={[0.06, 0.34, 0.92]} />
        <meshStandardMaterial color="#bae6fd" roughness={0.15} metalness={0.3} />
      </mesh>
      {/* Chaminé de exaustão */}
      <mesh castShadow position={[2.45, 1.68, 0]}>
        <cylinderGeometry args={[0.12, 0.15, 0.45, 10]} />
        <meshStandardMaterial color="#334155" roughness={0.55} metalness={0.45} />
      </mesh>
      {/* Farol frontal */}
      <mesh position={[3.18, 1.15, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.14, 0.14, 0.08, 10]} />
        <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={1.1} />
      </mesh>
      {/* Limpa-trilhos frontal */}
      <mesh castShadow position={[3.28, 0.4, 0]}>
        <boxGeometry args={[0.25, 0.3, 1.24]} />
        <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.5} />
      </mesh>

      {/* Engates entre locomotiva e vagões */}
      <mesh position={[0.48, 0.5, 0]}>
        <boxGeometry args={[0.42, 0.12, 0.24]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} />
      </mesh>
      <mesh position={[-2.42, 0.5, 0]}>
        <boxGeometry args={[0.42, 0.12, 0.24]} />
        <meshStandardMaterial color="#1e293b" metalness={0.5} />
      </mesh>

      {/* Vagão 1 (contêiner laranja) */}
      <mesh castShadow position={[-0.95, 0.5, 0]}>
        <boxGeometry args={[2.55, 0.22, 1.26]} />
        <meshStandardMaterial color="#334155" roughness={0.65} />
      </mesh>
      <mesh castShadow position={[-0.95, 1.12, 0]}>
        <boxGeometry args={[2.32, 1.04, 1.14]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.55} />
      </mesh>

      {/* Vagão 2 (contêiner azul-ciano) */}
      <mesh castShadow position={[-3.85, 0.5, 0]}>
        <boxGeometry args={[2.55, 0.22, 1.26]} />
        <meshStandardMaterial color="#334155" roughness={0.65} />
      </mesh>
      <mesh castShadow position={[-3.85, 1.12, 0]}>
        <boxGeometry args={[2.32, 1.04, 1.14]} />
        <meshStandardMaterial color="#0ea5e9" roughness={0.55} />
      </mesh>

      {/* Rodas cilíndricas de aço em ambos os lados */}
      {wheelXs.flatMap((x) =>
        [-0.58, 0.58].map((z) => (
          <mesh key={`${x},${z}`} position={[x, 0.28, z]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.22, 0.22, 0.1, 12]} />
            <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.6} />
          </mesh>
        )),
      )}
    </group>
  );
}

/** Avião cargueiro feito exclusivamente com primitivas Three.js (caixas e cilindros/cones). */
function CargoPlaneModel() {
  return (
    <group>
      {/* Fuselagem cilíndrica principal apontando para leste (+X) */}
      <mesh castShadow position={[0, 1.05, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.48, 0.44, 4.4, 14]} />
        <meshStandardMaterial color="#eef3f7" roughness={0.35} metalness={0.2} />
      </mesh>
      {/* Faixa verde do modal aéreo na fuselagem */}
      <mesh position={[0.05, 1.05, 0]}>
        <boxGeometry args={[4.2, 0.18, 0.98]} />
        <meshStandardMaterial color="#3ecf8e" roughness={0.4} />
      </mesh>
      {/* Nariz cônico */}
      <mesh castShadow position={[2.65, 1.02, 0]} rotation-z={-Math.PI / 2}>
        <coneGeometry args={[0.47, 1.05, 14]} />
        <meshStandardMaterial color="#eef3f7" roughness={0.35} metalness={0.2} />
      </mesh>
      {/* Visor da cabine */}
      <mesh position={[2.15, 1.24, 0]}>
        <boxGeometry args={[0.52, 0.24, 0.62]} />
        <meshStandardMaterial color="#1e3a4c" roughness={0.15} metalness={0.4} />
      </mesh>
      {/* Cone traseiro */}
      <mesh castShadow position={[-2.55, 1.08, 0]} rotation-z={Math.PI / 2}>
        <coneGeometry args={[0.42, 0.85, 12]} />
        <meshStandardMaterial color="#dfe7ed" roughness={0.4} />
      </mesh>
      {/* Asas principais */}
      <mesh castShadow position={[0.2, 0.98, 0]}>
        <boxGeometry args={[1.15, 0.12, 4.9]} />
        <meshStandardMaterial color="#d8e2e8" roughness={0.4} metalness={0.25} />
      </mesh>
      {/* Pontas das asas (winglets) */}
      <mesh position={[0.05, 1.18, -2.44]}>
        <boxGeometry args={[0.65, 0.42, 0.08]} />
        <meshStandardMaterial color="#3ecf8e" roughness={0.4} />
      </mesh>
      <mesh position={[0.05, 1.18, 2.44]}>
        <boxGeometry args={[0.65, 0.42, 0.08]} />
        <meshStandardMaterial color="#3ecf8e" roughness={0.4} />
      </mesh>
      {/* Turbinas sob as asas */}
      {[-1.25, 1.25].map((z) => (
        <mesh key={z} castShadow position={[0.45, 0.74, z]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.2, 0.18, 0.88, 12]} />
          <meshStandardMaterial color="#334155" roughness={0.45} metalness={0.45} />
        </mesh>
      ))}
      {/* Deriva vertical da cauda e estabilizadores horizontais */}
      <mesh castShadow position={[-2.25, 1.72, 0]}>
        <boxGeometry args={[0.92, 1.15, 0.1]} />
        <meshStandardMaterial color="#3ecf8e" roughness={0.4} />
      </mesh>
      <mesh castShadow position={[-2.35, 1.22, 0]}>
        <boxGeometry args={[0.62, 0.09, 2.05]} />
        <meshStandardMaterial color="#d8e2e8" roughness={0.4} />
      </mesh>
      {/* Trem de pouso */}
      {[
        [1.7, 0],
        [-0.1, -0.7],
        [-0.1, 0.7],
      ].map(([x, z], idx) => (
        <group key={idx} position={[x!, 0, z!]}>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.55, 8]} />
            <meshStandardMaterial color="#475569" metalness={0.5} />
          </mesh>
          <mesh position={[0, 0.16, 0]} rotation-x={Math.PI / 2}>
            <cylinderGeometry args={[0.16, 0.16, 0.14, 10]} />
            <meshStandardMaterial color="#111827" roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Navio porta-contêineres feito exclusivamente com primitivas Three.js (caixas e cilindros). */
function CargoShipModel() {
  const containers: { x: number; y: number; z: number; color: string }[] = [
    { x: -0.75, y: 1.38, z: -0.52, color: "#ef4444" },
    { x: -0.75, y: 1.38, z: 0.52, color: "#2563eb" },
    { x: -0.75, y: 2.0, z: -0.52, color: "#f59e0b" },
    { x: 0.85, y: 1.38, z: -0.52, color: "#10b981" },
    { x: 0.85, y: 1.38, z: 0.52, color: "#f59e0b" },
    { x: 0.85, y: 2.0, z: 0.52, color: "#39dacf" },
    { x: 2.25, y: 1.38, z: 0, color: "#2563eb" },
  ];
  return (
    <group>
      {/* Parte inferior do casco (linha d'água vermelha) */}
      <mesh castShadow position={[0.2, 0.28, 0]}>
        <boxGeometry args={[6.4, 0.46, 2.25]} />
        <meshStandardMaterial color="#991b1b" roughness={0.65} />
      </mesh>
      {/* Casco principal azul-marinho */}
      <mesh castShadow position={[0.2, 0.78, 0]}>
        <boxGeometry args={[6.6, 0.62, 2.38]} />
        <meshStandardMaterial color="#1e3a5f" roughness={0.5} metalness={0.15} />
      </mesh>
      {/* Proa afilada apontando para leste (+X) */}
      <mesh castShadow position={[3.9, 0.65, 0]} rotation-y={Math.PI / 4}>
        <boxGeometry args={[1.55, 0.92, 1.55]} />
        <meshStandardMaterial color="#1e3a5f" roughness={0.5} metalness={0.15} />
      </mesh>
      {/* Convés */}
      <mesh position={[0.2, 1.09, 0]}>
        <boxGeometry args={[6.3, 0.06, 2.15]} />
        <meshStandardMaterial color="#64748b" roughness={0.8} />
      </mesh>
      {/* Contêineres empilhados no convés */}
      {containers.map((c, idx) => (
        <mesh key={idx} castShadow position={[c.x, c.y, c.z]}>
          <boxGeometry args={[1.42, 0.58, 0.9]} />
          <meshStandardMaterial color={c.color} roughness={0.55} />
        </mesh>
      ))}
      {/* Superestrutura / ponte de comando na popa (-X) */}
      <mesh castShadow position={[-2.35, 1.78, 0]}>
        <boxGeometry args={[1.18, 1.32, 1.95]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.45} />
      </mesh>
      <mesh castShadow position={[-2.2, 2.62, 0]}>
        <boxGeometry args={[0.92, 0.46, 2.15]} />
        <meshStandardMaterial color="#ffffff" roughness={0.4} />
      </mesh>
      {/* Janela panorâmica da ponte */}
      <mesh position={[-1.72, 2.65, 0]}>
        <boxGeometry args={[0.06, 0.24, 1.85]} />
        <meshStandardMaterial color="#0f293d" roughness={0.15} metalness={0.4} />
      </mesh>
      {/* Chaminé cilíndrica */}
      <mesh castShadow position={[-2.62, 2.9, 0]}>
        <cylinderGeometry args={[0.22, 0.28, 0.95, 10]} />
        <meshStandardMaterial color="#39dacf" roughness={0.45} />
      </mesh>
      <mesh position={[-2.62, 3.32, 0]}>
        <cylinderGeometry args={[0.23, 0.23, 0.16, 10]} />
        <meshStandardMaterial color="#1e293b" roughness={0.5} />
      </mesh>
      {/* Mastro de radar */}
      <mesh position={[-2.15, 3.22, 0]}>
        <cylinderGeometry args={[0.04, 0.05, 0.85, 8]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.5} />
      </mesh>
      <mesh position={[-2.15, 3.55, 0]}>
        <boxGeometry args={[0.08, 0.08, 0.9]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.5} />
      </mesh>
    </group>
  );
}

/** Área externa de modais com os 4 veículos, placas e animação curta de partida ao expedir. */
function ModalAreaView() {
  const vehicleRefs = useRef<Record<TransportModal, THREE.Group | null>>({
    rodoviario: null,
    ferroviario: null,
    aeroviario: null,
    maritimo: null,
  });
  const animRef = useRef<Record<TransportModal, number>>({
    rodoviario: -1,
    ferroviario: -1,
    aeroviario: -1,
    maritimo: -1,
  });
  const seenShipments = useRef<Set<number>>(new Set());
  const lastGameRef = useRef<object | null>(null);

  useFrame((state, delta) => {
    const g = runtime.game;
    const d = g?.logistics.delivery;
    if (g !== lastGameRef.current) {
      lastGameRef.current = g;
      seenShipments.current.clear();
      if (d) {
        for (const sh of d.activeShipments) seenShipments.current.add(sh.id);
      }
      for (const m of MODAL_ORDER) animRef.current[m] = -1;
    }

    if (d) {
      for (const sh of d.activeShipments) {
        if (!seenShipments.current.has(sh.id)) {
          seenShipments.current.add(sh.id);
          animRef.current[sh.modal] = 0;
        }
      }
    }

    const dt = Math.min(delta, 0.05);
    const reduced = Boolean(g?.extra.reduced);
    const elapsed = state.clock.elapsedTime;

    for (const modal of MODAL_ORDER) {
      const grp = vehicleRefs.current[modal];
      if (!grp) continue;
      const st = MODAL_STATIONS[modal];
      let t = animRef.current[modal];
      if (t >= 0) {
        t += dt;
        if (t >= DEPART_TOTAL) {
          animRef.current[modal] = -1;
          t = -1;
        } else {
          animRef.current[modal] = t;
        }
      }

      let dx = 0;
      let dy = 0;
      let pitchZ = 0;
      let rollX = 0;
      let scale = 1;

      if (t >= 0) {
        if (t < DEPART_OUT) {
          const u = t / DEPART_OUT;
          const easeIn = u * u;
          if (modal === "aeroviario") {
            dx = easeIn * 13.5;
            const lift = Math.max(0, (u - 0.3) / 0.7);
            dy = lift * lift * 4.4;
            pitchZ = lift * 0.25;
          } else if (modal === "ferroviario") {
            dx = easeIn * 12.5;
          } else if (modal === "rodoviario") {
            dx = easeIn * 12.0;
          } else {
            dx = easeIn * 11.0;
            if (!reduced) rollX = Math.sin(elapsed * 3.5) * 0.035;
          }
          // Encolhe suavemente ao cruzar o limite leste do mapa para não atravessar a cerca.
          const worldX = st.x + dx;
          if (worldX > WORLD_WIDTH - 3.5) {
            scale = Math.max(0, 1 - (worldX - (WORLD_WIDTH - 3.5)) / 3.0);
          }
        } else {
          const u = (t - DEPART_OUT) / (DEPART_TOTAL - DEPART_OUT);
          const easeOut = 1 - (1 - u) * (1 - u);
          dx = (1 - easeOut) * -5.8;
          scale = Math.min(1, u * 2.4);
        }
      } else if (modal === "maritimo" && !reduced) {
        dy = Math.sin(elapsed * 1.8) * 0.06;
        rollX = Math.sin(elapsed * 1.4) * 0.02;
      }

      grp.position.set(st.x + dx, dy, st.z);
      grp.rotation.set(rollX, 0, pitchZ);
      grp.scale.setScalar(Math.max(0.001, scale));
      grp.visible = scale > 0.02;
    }
  });

  return (
    <group>
      {MODAL_ORDER.map((modal) => {
        const st = MODAL_STATIONS[modal];
        const signY = modal === "maritimo" ? 3.9 : 3.2;
        return (
          <group key={modal}>
            <WorldSign
              text={`${MODAL_NAMES[modal].toUpperCase()} · ${st.label.toUpperCase()}`}
              color={st.color}
              x={st.x}
              z={st.z - (modal === "maritimo" ? 2.4 : 1.7)}
              y={signY}
              width={4.6}
            />
            <group
              ref={(el) => {
                vehicleRefs.current[modal] = el;
              }}
              position={[st.x, 0, st.z]}
            >
              {modal === "rodoviario" && (
                <Suspense fallback={<RoadTruckFallback />}>
                  <RoadTruckModel />
                </Suspense>
              )}
              {modal === "ferroviario" && <FreightTrainModel />}
              {modal === "aeroviario" && <CargoPlaneModel />}
              {modal === "maritimo" && <CargoShipModel />}
            </group>
          </group>
        );
      })}
    </group>
  );
}

function DistributionTerminalView({ splitActive = false }: { splitActive?: boolean }) {
  const screenMat = useRef<THREE.MeshStandardMaterial>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const text = useRef<HTMLSpanElement>(null);
  const lastSig = useRef("");
  const show = useUI((s) => s.screen === "game" && !s.paused && !s.tutorial);
  const badge = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 560;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);
  useEffect(() => () => badge.texture.dispose(), [badge]);

  useFrame((state) => {
    const g = runtime.game;
    const d = g?.logistics.delivery;
    const inUse = Boolean(d?.terminalUsers.some(Boolean));
    const ordersCount = d?.warehouseOrders.length ?? 0;
    const pulse = g?.extra.reduced ? 1 : 1 + Math.sin(state.clock.elapsedTime * 4.5) * 0.07;
    if (ringRef.current) ringRef.current.scale.set(pulse, pulse, 1);
    const accent = inUse ? "#3ecf8e" : ordersCount > 0 ? "#f2c230" : "#38bdf8";
    if (screenMat.current) {
      screenMat.current.color.set(accent);
      screenMat.current.emissive.set(accent);
    }
    const label = inUse
      ? "TERMINAL EM USO · ESC FECHA"
      : ordersCount > 0
        ? `TERMINAL DE DISTRIBUIÇÃO · ${ordersCount} pedido${ordersCount > 1 ? "s" : ""} · [E]`
        : "TERMINAL DE DISTRIBUIÇÃO · [E]";
    if (text.current && lastSig.current !== label) {
      text.current.textContent = label;
    }
    if (splitActive && lastSig.current !== label && badge.ctx) {
      const { ctx, canvas, texture } = badge;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(18, 26, 32, 0.94)";
      ctx.beginPath();
      ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 16);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.font = '800 28px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 32);
      texture.needsUpdate = true;
    }
    lastSig.current = label;
  });

  return (
    <group position={[TERMINAL_POINT.x, 0, TERMINAL_POINT.z]}>
      <mesh ref={ringRef} rotation-x={-Math.PI / 2} position={[0, 0.035, 0]}>
        <ringGeometry args={[0.9, 1.15, 28]} />
        <meshBasicMaterial color="#f2c230" transparent opacity={0.85} />
      </mesh>
      <mesh castShadow position={[0, 0.55, 0]}>
        <boxGeometry args={[0.85, 1.1, 0.65]} />
        <meshStandardMaterial color="#263238" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh castShadow position={[0, 1.25, -0.08]} rotation-x={-0.35}>
        <boxGeometry args={[0.92, 0.58, 0.1]} />
        <meshStandardMaterial color="#182026" roughness={0.4} metalness={0.4} />
      </mesh>
      <mesh position={[0, 1.26, -0.02]} rotation-x={-0.35}>
        <boxGeometry args={[0.8, 0.46, 0.03]} />
        <meshStandardMaterial
          ref={screenMat}
          color="#f2c230"
          emissive="#f2c230"
          emissiveIntensity={0.65}
        />
      </mesh>
      {show && !splitActive && (
        <Html position={[0, 2.05, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <span
            ref={text}
            className="whitespace-nowrap rounded border border-primary/70 bg-background/92 px-2 py-1 text-[10px] font-bold text-primary shadow"
          />
        </Html>
      )}
      {show && splitActive && (
        <sprite position={[0, 2.1, 0]} scale={[3.8, 0.88, 1]}>
          <spriteMaterial map={badge.texture} transparent depthWrite={false} />
        </sprite>
      )}
    </group>
  );
}

function addMagneticLine(parts: Part[], pts: readonly AgvPoint[], color: string, width: number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.01) continue;
    const horizontal = Math.abs(dx) >= Math.abs(dz);
    parts.push({
      x: (a.x + b.x) / 2,
      y: 0.026,
      z: (a.z + b.z) / 2,
      w: horizontal ? len + width : width,
      h: 0.018,
      d: horizontal ? width : len + width,
      color,
    });
  }
}

function AgvMagneticTrack() {
  const groupRefs = useRef<(THREE.Group | null)[]>([]);
  const routeParts = useMemo(
    () =>
      AGV_ROUTE_OPTIONS.map((route) => {
        const parts: Part[] = [];
        const mainColor =
          route.risk === "baixo" ? "#34d399" : route.risk === "moderado" ? "#38bdf8" : "#fb923c";
        const branchColor =
          route.risk === "baixo" ? "#6ee7b7" : route.risk === "moderado" ? "#7dd3fc" : "#fdba74";
        addMagneticLine(parts, route.floorPath, mainColor, 0.2);
        for (const branch of route.branches) {
          addMagneticLine(parts, branch, branchColor, 0.14);
        }
        return parts;
      }),
    [],
  );

  useFrame(() => {
    const d = runtime.game?.logistics.delivery;
    const active = Boolean(d && d.agvLevel > 0);
    const selected = d?.agvRoute ?? 0;
    for (let i = 0; i < AGV_ROUTE_OPTIONS.length; i++) {
      const grp = groupRefs.current[i];
      if (grp) grp.visible = active && selected === i;
    }
  });

  return (
    <group>
      {routeParts.map((parts, idx) => (
        <group
          key={idx}
          ref={(el) => {
            groupRefs.current[idx] = el;
          }}
          visible={false}
        >
          <Instances parts={parts} />
        </group>
      ))}
    </group>
  );
}

function AgvView({ index }: { index: number }) {
  const ref = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const g = runtime.game;
    const d = g?.logistics.delivery;
    const a = d?.agvs[index];
    const o = ref.current;
    if (!g || !d || !a || !o) return;
    o.visible = d.agvLevel >= (index === 0 ? 1 : 3);
    o.position.set(a.x, 0, a.z);
    o.rotation.y = a.heading;
    if (beacon.current) {
      beacon.current.color.set(a.stopped ? "#f59e0b" : "#62cfa6");
      beacon.current.emissive.set(a.stopped ? "#f59e0b" : "#62cfa6");
      beacon.current.emissiveIntensity = Math.sin(g.time * 7) > 0 ? 1.5 : 0.25;
    }
  });
  return (
    <group ref={ref} visible={false}>
      <mesh castShadow position={[0, 0.22, 0]}>
        <boxGeometry args={[0.8, 0.38, 1.1]} />
        <meshStandardMaterial color="#e5ebe4" roughness={0.55} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.43, 0]}>
        <boxGeometry args={[0.76, 0.08, 0.96]} />
        <meshStandardMaterial color="#34434a" />
      </mesh>
      <mesh position={[0, 0.35, 0.56]}>
        <boxGeometry args={[0.6, 0.1, 0.02]} />
        <meshStandardMaterial color="#62cfa6" emissive="#62cfa6" emissiveIntensity={0.7} />
      </mesh>
      {[-0.42, 0.42].flatMap((x) =>
        [-0.3, 0.3].map((z) => (
          <mesh key={`${x},${z}`} position={[x, 0.13, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.12, 0.12, 0.08, 10]} />
            <meshStandardMaterial color="#263035" />
          </mesh>
        )),
      )}
      <mesh position={[0.3, 0.52, -0.4]}>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial ref={beacon} color="#f1dc85" emissive="#f1dc85" />
      </mesh>
    </group>
  );
}

function AisleAgvView({ index }: { index: number }) {
  const ref = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(() => {
    const g = runtime.game;
    const a = g?.logistics.delivery.aisleAgvs[index];
    const o = ref.current;
    if (!g || !a || !o) return;
    o.visible = a.active;
    if (!a.active) return;
    o.position.set(a.x, 0, a.z);
    o.rotation.y = a.heading;
    if (beacon.current) {
      beacon.current.emissiveIntensity = g.extra.reduced
        ? 0.9
        : Math.sin(g.time * 8 + index) > 0
          ? 1.6
          : 0.2;
    }
  });
  return (
    <group ref={ref} visible={false}>
      <mesh castShadow position={[0, 0.22, 0]}>
        <boxGeometry args={[0.78, 0.36, 1.05]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.42, 0]}>
        <boxGeometry args={[0.72, 0.08, 0.92]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      <mesh position={[0, 0.28, 0.54]}>
        <boxGeometry args={[0.64, 0.12, 0.03]} />
        <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={0.85} />
      </mesh>
      {[-0.4, 0.4].flatMap((x) =>
        [-0.28, 0.28].map((z) => (
          <mesh key={`${x},${z}`} position={[x, 0.12, z]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.11, 0.11, 0.08, 10]} />
            <meshStandardMaterial color="#171b1d" />
          </mesh>
        )),
      )}
      <mesh position={[0, 0.52, -0.3]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshStandardMaterial ref={beacon} color="#fbbf24" emissive="#f59e0b" />
      </mesh>
    </group>
  );
}

function SupplierTruckView() {
  const ref = useRef<THREE.Group>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const lastSig = useRef("");
  const badge = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);
  useEffect(() => () => badge.texture.dispose(), [badge]);

  useFrame((_, delta) => {
    const g = runtime.game;
    const st = g?.logistics.delivery.supplierTruck;
    const root = ref.current;
    if (!g || !st || !root) return;
    const targetX = st.active ? SUPPLIER_DOCK.dockX : SUPPLIER_DOCK.dockX - 7;
    root.position.x += (targetX - root.position.x) * (1 - Math.exp(-5 * Math.min(delta, 0.05)));
    root.visible = root.position.x > SUPPLIER_DOCK.dockX - 6.6;

    const sig = st.active
      ? `on:${st.unloaded}/${st.totalPallets}:${Math.ceil(st.timeLeft)}`
      : `off:${Math.ceil(st.nextArriveIn)}`;
    if (lastSig.current !== sig && badge.ctx) {
      lastSig.current = sig;
      const { ctx, canvas, texture } = badge;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = st.active ? "rgba(24, 18, 10, 0.92)" : "rgba(18, 24, 28, 0.85)";
      ctx.beginPath();
      ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 18);
      ctx.fill();
      ctx.strokeStyle = st.active && st.timeLeft <= 12 ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = st.active ? "#fde68a" : "#cbd5e1";
      ctx.font = '800 34px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = st.active
        ? `FORNECEDOR · ${st.unloaded}/${st.totalPallets} · ${Math.ceil(st.timeLeft)}s`
        : `PRÓXIMO FORNECEDOR · ${Math.max(1, Math.ceil(st.nextArriveIn))}s`;
      ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 36);
      texture.needsUpdate = true;
    }
  });

  return (
    <group>
      <group ref={ref} position={[SUPPLIER_DOCK.dockX - 7, 0, SUPPLIER_DOCK.z]}>
        <mesh castShadow position={[0, 1.35, 0]}>
          <boxGeometry args={[2.3, 2.3, 5.4]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.35, 0]}>
          <boxGeometry args={[2.34, 0.35, 5.42]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.5} />
        </mesh>
        <mesh castShadow position={[0, 0.95, 3.35]}>
          <boxGeometry args={[2.1, 1.6, 1.4]} />
          <meshStandardMaterial color="#d97706" roughness={0.5} />
        </mesh>
        <mesh position={[0, 1.25, 4.06]}>
          <boxGeometry args={[1.7, 0.55, 0.05]} />
          <meshStandardMaterial color="#93c5fd" roughness={0.2} />
        </mesh>
      </group>
      <sprite
        ref={sprite}
        position={[SUPPLIER_DOCK.x + 0.6, 2.55, SUPPLIER_DOCK.z]}
        scale={[3.8, 0.95, 1]}
      >
        <spriteMaterial map={badge.texture} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

function AgvControl({ splitActive = false }: { splitActive?: boolean }) {
  const text = useRef<HTMLSpanElement>(null);
  const screenMat = useRef<THREE.MeshStandardMaterial>(null);
  const lastSig = useRef("");
  const show = useUI((s) => s.screen === "game" && !s.paused && !s.tutorial);
  const badge = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);
  useEffect(() => () => badge.texture.dispose(), [badge]);

  useFrame(() => {
    const d = runtime.game?.logistics.delivery;
    const level = d?.agvLevel ?? 0;
    const route = AGV_ROUTE_OPTIONS[d?.agvRoute ?? 0] ?? AGV_ROUTE_OPTIONS[0];
    const accent =
      level <= 0
        ? "#f59e0b"
        : route.risk === "baixo"
          ? "#34d399"
          : route.risk === "moderado"
            ? "#38bdf8"
            : "#fb923c";
    if (screenMat.current) {
      screenMat.current.color.set(accent);
      screenMat.current.emissive.set(accent);
    }
    const label =
      level > 0
        ? `AGV Nv ${level} · Rota ${route.id + 1}: ${route.shortName} (${route.riskLabel})`
        : "AGV bloqueado · 3★ Fase 1 + Oficina Kaizen";
    if (text.current && lastSig.current !== label) {
      text.current.textContent = label;
    }
    if (splitActive && lastSig.current !== label && badge.ctx) {
      const { ctx, canvas, texture } = badge;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(22, 30, 34, 0.92)";
      ctx.beginPath();
      ctx.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 16);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.font = '700 28px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 32);
      texture.needsUpdate = true;
    }
    lastSig.current = label;
  });
  return (
    <group position={[AGV_CONTROL.x, 0, AGV_CONTROL.z]}>
      <mesh castShadow position={[0, 0.5, 0]}>
        <boxGeometry args={[0.65, 1, 0.5]} />
        <meshStandardMaterial color="#34434a" />
      </mesh>
      <mesh position={[0, 1, 0.1]} rotation-x={-0.3}>
        <boxGeometry args={[0.55, 0.35, 0.08]} />
        <meshStandardMaterial
          ref={screenMat}
          color="#62cfa6"
          emissive="#62cfa6"
          emissiveIntensity={0.45}
        />
      </mesh>
      {show && !splitActive && (
        <Html position={[0, 1.6, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
          <span
            ref={text}
            className="whitespace-nowrap rounded bg-background/90 px-2 py-1 text-[10px] font-bold text-success"
          />
        </Html>
      )}
      {show && splitActive && (
        <sprite position={[0, 1.6, 0]} scale={[3.4, 0.85, 1]}>
          <spriteMaterial map={badge.texture} transparent depthWrite={false} />
        </sprite>
      )}
    </group>
  );
}
