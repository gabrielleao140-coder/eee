import { useMemo } from "react";
import type { ItemKind, LabelColor, ProductKind } from "../sim/types";
import { boxLabelTexture } from "./textures";
import { MODELS, useFitted } from "./models";

const BOX_SIZE = 0.5;

function Pcb({ soldered }: { soldered?: boolean }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.02, 0]}>
        <boxGeometry args={[0.42, 0.04, 0.32]} />
        <meshStandardMaterial color="#1f8a4c" roughness={0.6} />
      </mesh>
      {(
        [
          [-0.1, -0.06],
          [0.08, 0.05],
          [0.12, -0.08],
        ] as const
      ).map(([x, z], i) => (
        <mesh key={i} position={[x, 0.06, z]}>
          <boxGeometry args={[0.1, 0.04, 0.08]} />
          <meshStandardMaterial color="#1b1d20" roughness={0.4} />
        </mesh>
      ))}
      {[-0.12, 0, 0.12].map((z, i) => (
        <mesh key={"t" + i} position={[0, 0.042, z]}>
          <boxGeometry args={[0.36, 0.005, 0.012]} />
          <meshStandardMaterial color="#d8b04a" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
      {soldered && (
        <>
          {(
            [
              [-0.15, 0.1],
              [-0.02, 0.1],
              [0.15, 0.1],
              [-0.15, -0.12],
            ] as const
          ).map(([x, z], i) => (
            <mesh key={"s" + i} position={[x, 0.05, z]}>
              <sphereGeometry args={[0.025, 10, 8]} />
              <meshStandardMaterial color="#e6e9ec" metalness={1} roughness={0.15} />
            </mesh>
          ))}
          <mesh position={[0.17, 0.07, 0.11]}>
            <sphereGeometry args={[0.03, 10, 8]} />
            <meshStandardMaterial color="#5dff8f" emissive="#3dff7a" emissiveIntensity={2.5} />
          </mesh>
        </>
      )}
    </group>
  );
}

function Shell({ color = "#4b555c" }: { color?: string }) {
  return (
    <group>
      <mesh castShadow position={[0, 0.11, 0]}>
        <boxGeometry args={[0.42, 0.22, 0.3]} />
        <meshStandardMaterial color={color} metalness={0.55} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.12, 0.151]}>
        <planeGeometry args={[0.34, 0.15]} />
        <meshStandardMaterial color="#20262b" roughness={0.8} />
      </mesh>
    </group>
  );
}

function Battery() {
  return (
    <group rotation={[0, 0, Math.PI / 2]} position={[0, 0.1, 0]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.1, 0.1, 0.34, 16]} />
        <meshStandardMaterial color="#f2c230" roughness={0.35} metalness={0.2} />
      </mesh>
      <mesh position={[0, -0.08, 0]}>
        <cylinderGeometry args={[0.102, 0.102, 0.17, 16]} />
        <meshStandardMaterial color="#1d1f22" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.185, 0]}>
        <cylinderGeometry args={[0.04, 0.04, 0.04, 10]} />
        <meshStandardMaterial color="#cfd4d8" metalness={1} roughness={0.2} />
      </mesh>
    </group>
  );
}

function Sheet() {
  return (
    <group>
      {[0, 1].map((i) => (
        <mesh key={i} castShadow={i === 0} position={[i * 0.02, 0.03 + i * 0.055, -i * 0.02]}>
          <boxGeometry args={[0.52, 0.045, 0.42]} />
          <meshStandardMaterial color="#aab4bb" metalness={0.85} roughness={0.28} />
        </mesh>
      ))}
    </group>
  );
}

function Radio() {
  return (
    <group>
      <mesh castShadow position={[0, 0.15, 0]}>
        <boxGeometry args={[0.46, 0.3, 0.2]} />
        <meshStandardMaterial color="#d6453b" roughness={0.45} />
      </mesh>
      <mesh position={[-0.1, 0.15, 0.101]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.01, 20]} />
        <meshStandardMaterial color="#2a2d31" roughness={0.9} />
      </mesh>
      <mesh position={[0.12, 0.2, 0.101]}>
        <planeGeometry args={[0.14, 0.07]} />
        <meshStandardMaterial color="#b8f1ff" emissive="#7fdcff" emissiveIntensity={1.2} />
      </mesh>
      <mesh position={[0.17, 0.42, -0.05]} rotation={[0, 0, -0.35]}>
        <cylinderGeometry args={[0.008, 0.008, 0.3, 6]} />
        <meshStandardMaterial color="#d0d4d8" metalness={1} roughness={0.2} />
      </mesh>
    </group>
  );
}

function Flashlight() {
  return (
    <group position={[0, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.07, 0.07, 0.36, 16]} />
        <meshStandardMaterial color="#2c6fd6" roughness={0.35} metalness={0.3} />
      </mesh>
      <mesh position={[0, 0.22, 0]}>
        <cylinderGeometry args={[0.11, 0.075, 0.1, 16]} />
        <meshStandardMaterial color="#c7ccd0" metalness={0.9} roughness={0.2} />
      </mesh>
      <mesh position={[0, 0.275, 0]}>
        <cylinderGeometry args={[0.095, 0.095, 0.01, 16]} />
        <meshStandardMaterial color="#fff8d0" emissive="#fff0a0" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

function Remote() {
  return (
    <group>
      <mesh castShadow position={[0, 0.04, 0]}>
        <boxGeometry args={[0.16, 0.07, 0.42]} />
        <meshStandardMaterial color="#26292e" roughness={0.45} />
      </mesh>
      {[
        ["#e5483b", -0.12],
        ["#3ecf8e", -0.03],
        ["#3d8bfd", 0.05],
        ["#f2c230", 0.13],
      ].map(([c, z], i) => (
        <mesh key={i} position={[0, 0.08, z as number]}>
          <cylinderGeometry args={[0.025, 0.025, 0.02, 10]} />
          <meshStandardMaterial color={c as string} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Scrap() {
  return (
    <group position={[0, 0.12, 0]}>
      <mesh castShadow rotation={[0.4, 0.7, 0.2]}>
        <dodecahedronGeometry args={[0.17, 0]} />
        <meshStandardMaterial color="#6b4a33" roughness={0.9} metalness={0.4} flatShading />
      </mesh>
      <mesh castShadow position={[0.12, 0.02, 0.06]} rotation={[1, 0.2, 0.6]}>
        <tetrahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial color="#3e3a36" roughness={0.8} metalness={0.5} flatShading />
      </mesh>
    </group>
  );
}

function Box({
  product,
  label,
}: {
  product?: ProductKind | undefined;
  label?: LabelColor | null | undefined;
}) {
  const fitted = useFitted(MODELS.boxSmall, { footprint: BOX_SIZE });
  const obj = useMemo(() => fitted.object.clone(true), [fitted]);
  const tex = boxLabelTexture(product, label);
  return (
    <group>
      <primitive object={obj} />
      <mesh position={[0, fitted.size.y + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.3, 0.3]} />
        <meshStandardMaterial map={tex} roughness={0.7} />
      </mesh>
    </group>
  );
}

export function ItemMesh({
  kind,
  product,
  label,
}: {
  kind: ItemKind;
  product?: ProductKind | undefined;
  label?: LabelColor | null | undefined;
}) {
  switch (kind) {
    case "chapa":
      return <Sheet />;
    case "placa":
      return <Pcb />;
    case "placa_soldada":
      return <Pcb soldered />;
    case "bateria":
      return <Battery />;
    case "carcaca":
      return <Shell />;
    case "radio":
      return <Radio />;
    case "lanterna":
      return <Flashlight />;
    case "controle":
      return <Remote />;
    case "caixa":
      return <Box product={product} label={label} />;
    case "sucata":
      return <Scrap />;
  }
}
