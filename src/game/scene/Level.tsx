import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import type { Game } from "../sim/game";
import type { Tile } from "../sim/types";
import { MODELS, useFitted } from "./models";
import { DOCK_COLORS, runtime } from "./runtime";
import {
  concreteTexture,
  counterTopTexture,
  floorTexture,
  grainTexture,
  hazardTexture,
  signTexture,
  wallTexture,
} from "./textures";

const COUNTER_BASES = new Set(["counter", "assembly", "weld", "press", "packer"]);

function Instanced({
  mats,
  geometry,
  material,
}: {
  mats: THREE.Matrix4[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, mats.length));
    mats.forEach((mt, i) => m.setMatrixAt(i, mt));
    m.count = mats.length;
    m.castShadow = true;
    m.receiveShadow = true;
    m.instanceMatrix.needsUpdate = true;
    return m;
  }, [mats, geometry, material]);
  return <primitive object={mesh} />;
}

const m4 = (x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion(),
    new THREE.Vector3(sx, sy, sz),
  );

export function LevelStatic({ game }: { game: Game }) {
  const { w, h, tiles, level } = game;
  const floorTex = useMemo(() => floorTexture(level.grid), [level.grid]);
  const asphalt = useMemo(() => concreteTexture(), []);
  const floorGrain = useMemo(() => grainTexture([Math.ceil(w / 3), Math.ceil(h / 3)]), [w, h]);
  const grain = useMemo(() => grainTexture([1, 1]), []);
  const outsideGrain = useMemo(() => grainTexture([10, 7]), []);
  const unitBox = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  const wallMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: wallTexture(),
        roughness: 0.85,
        color: "#c9d6dc",
        bumpMap: grain,
        bumpScale: 1.5,
      }),
    [grain],
  );
  const capMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#2b3236", roughness: 0.6 }),
    [],
  );
  const baseMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3c474e",
        roughness: 0.7,
        roughnessMap: grain,
        metalness: 0.55,
        bumpMap: grain,
        bumpScale: 1,
      }),
    [grain],
  );
  const topMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: counterTopTexture(),
        roughness: 0.45,
        roughnessMap: grain,
        metalness: 0.7,
      }),
    [grain],
  );
  const kickMat = useMemo(
    () => new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.7 }),
    [],
  );

  const { walls, caps, bases, tops, kicks } = useMemo(() => {
    const walls: THREE.Matrix4[] = [];
    const caps: THREE.Matrix4[] = [];
    const bases: THREE.Matrix4[] = [];
    const tops: THREE.Matrix4[] = [];
    const kicks: THREE.Matrix4[] = [];
    for (const t of tiles) {
      if (t.kind === "wall") {
        const front = t.z === h - 1;
        const hh = front ? 0.32 : 1.35;
        walls.push(m4(t.x, hh / 2, t.z, 1, hh, 1));
        caps.push(m4(t.x, hh + 0.03, t.z, 1.02, 0.06, 1.02));
      }
      if (COUNTER_BASES.has(t.kind)) {
        bases.push(m4(t.x, 0.43, t.z, 0.94, 0.86, 0.94));
        tops.push(m4(t.x, 0.88, t.z, 1, 0.08, 1));
        kicks.push(m4(t.x, 0.06, t.z, 0.96, 0.12, 0.96));
      }
    }
    return { walls, caps, bases, tops, kicks };
  }, [tiles, h]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(w - 1) / 2, 0, (h - 1) / 2]} receiveShadow>
        <planeGeometry args={[w, h]} />
        <meshStandardMaterial
          map={floorTex}
          roughness={1}
          roughnessMap={floorGrain}
          bumpMap={floorGrain}
          bumpScale={0.8}
          metalness={0.05}
        />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[(w - 1) / 2, -0.01, (h - 1) / 2]}
        receiveShadow
      >
        <planeGeometry args={[60, 40]} />
        <meshStandardMaterial map={asphalt} roughness={1} roughnessMap={outsideGrain} />
      </mesh>
      <Instanced mats={walls} geometry={unitBox} material={wallMat} />
      <Instanced mats={caps} geometry={unitBox} material={capMat} />
      <Instanced mats={bases} geometry={unitBox} material={baseMat} />
      <Instanced mats={tops} geometry={unitBox} material={topMat} />
      <Instanced mats={kicks} geometry={unitBox} material={kickMat} />
      {tiles.map((t) => (t.kind === "door" ? <Door key={t.x + "," + t.z} tile={t} /> : null))}
      {tiles.map((t) => (t.kind === "dock" ? <DockFrame key={t.x + "," + t.z} tile={t} /> : null))}
      {tiles.map((t) =>
        t.kind === "spawner" ? <SpawnerFrame key={t.x + "," + t.z} tile={t} /> : null,
      )}
    </group>
  );
}

function Door({ tile }: { tile: Tile }) {
  const a = useRef<THREE.Mesh>(null);
  const b = useRef<THREE.Mesh>(null);
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const tex = useMemo(() => hazardTexture(), []);
  const lastOpen = useRef(-1);
  const lastColor = useRef("");
  useFrame(() => {
    const g = runtime.game;
    if (!g) return;
    const open = g.door.amount;
    if (open !== lastOpen.current) {
      lastOpen.current = open;
      if (a.current) a.current.position.z = -0.25 - open * 0.42;
      if (b.current) b.current.position.z = 0.25 + open * 0.42;
    }
    if (lamp.current) {
      const c = g.door.open ? (g.door.t < 1.2 ? "#f2c230" : "#3ecf8e") : "#e5483b";
      if (c !== lastColor.current) {
        lastColor.current = c;
        lamp.current.color.set(c);
        lamp.current.emissive.set(c);
      }
    }
  });
  return (
    <group position={[tile.x, 0, tile.z]}>
      {[-0.47, 0.47].map((z) => (
        <mesh key={z} position={[0, 0.7, z]} castShadow>
          <boxGeometry args={[1, 1.4, 0.06]} />
          <meshStandardMaterial color="#2b3236" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 1.42, 0]} castShadow>
        <boxGeometry args={[0.3, 0.16, 1]} />
        <meshStandardMaterial color="#2b3236" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.09, 12, 10]} />
        <meshStandardMaterial ref={lamp} color="#3ecf8e" emissive="#3ecf8e" emissiveIntensity={2} />
      </mesh>
      <mesh ref={a} position={[0, 0.66, -0.25]} castShadow>
        <boxGeometry args={[0.16, 1.3, 0.5]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
      <mesh ref={b} position={[0, 0.66, 0.25]} castShadow>
        <boxGeometry args={[0.16, 1.3, 0.5]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
    </group>
  );
}

function DockFrame({ tile }: { tile: Tile }) {
  const color = DOCK_COLORS[tile.color!];
  const sign = useMemo(
    () => signTexture(`DOCA ${tile.color!.toUpperCase()}`, color),
    [tile.color, color],
  );
  const plate = useRef<THREE.MeshStandardMaterial>(null);
  const lastEmissive = useRef(-1);
  useFrame(() => {
    const next = 0.25 + tile.pulse * 2.5;
    if (plate.current && next !== lastEmissive.current) {
      lastEmissive.current = next;
      plate.current.emissiveIntensity = next;
    }
  });
  return (
    <group position={[tile.x, 0, tile.z]}>
      <mesh position={[0, 0.015, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1, 0.96]} />
        <meshStandardMaterial
          ref={plate}
          color={color}
          emissive={color}
          emissiveIntensity={0.25}
          roughness={0.5}
        />
      </mesh>
      {[-0.47, 0.47].map((z) => (
        <mesh key={z} position={[0, 0.8, z]} castShadow>
          <boxGeometry args={[1, 1.6, 0.08]} />
          <meshStandardMaterial color="#2b3236" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 1.58, 0]} castShadow>
        <boxGeometry args={[1.02, 0.12, 1.02]} />
        <meshStandardMaterial color={color} roughness={0.5} />
      </mesh>
      <mesh position={[-0.2, 2.05, 0.05]} rotation={[-0.35, 0, 0]}>
        <planeGeometry args={[1.5, 0.47]} />
        <meshStandardMaterial map={sign} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

function SpawnerFrame({ tile }: { tile: Tile }) {
  const sign = useMemo(() => signTexture("ENTRADA", "#2b3236", "#f2c230"), []);
  return (
    <group position={[tile.x, 0, tile.z]}>
      {[-0.47, 0.47].map((z) => (
        <mesh key={z} position={[0, 0.7, z]} castShadow>
          <boxGeometry args={[1, 1.4, 0.08]} />
          <meshStandardMaterial color="#2b3236" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[0, 1.2, 0]} castShadow>
        <boxGeometry args={[1, 0.4, 1]} />
        <meshStandardMaterial map={hazardTexture()} roughness={0.6} />
      </mesh>
      <mesh position={[0.6, 1.95, 0.1]} rotation={[-0.35, 0, 0]}>
        <planeGeometry args={[1.3, 0.4]} />
        <meshStandardMaterial map={sign} roughness={0.6} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// ---------- Procedural stations ----------

const STEEL = "#4f7f8c";
const DARK = "#263035";

/** C-frame hydraulic press on a bench; the ram pumps while working. */
function Press({ tile }: { tile: Tile }) {
  const ram = useRef<THREE.Group>(null);
  const glow = useRef<THREE.MeshStandardMaterial>(null);
  const lastColor = useRef("");
  useFrame((state) => {
    if (!ram.current) return;
    const working = tile.item?.kind === "chapa" && tile.state === "working";
    const t = state.clock.elapsedTime;
    const y = working ? 1.45 + Math.cos(t * 5) * 0.25 : 1.78;
    ram.current.position.y += (y - ram.current.position.y) * 0.3;
    if (glow.current) {
      const hot = tile.item?.kind === "carcaca" && tile.overtime > 3;
      const c =
        tile.state === "jammed" ? "#e5483b" : hot ? "#ff8a1f" : working ? "#f2c230" : "#3ecf8e";
      if (c !== lastColor.current) {
        lastColor.current = c;
        glow.current.color.set(c);
        glow.current.emissive.set(c);
      }
    }
  });
  return (
    <group position={[tile.x, 0, tile.z]}>
      <mesh castShadow position={[-0.4, 1.5, 0]}>
        <boxGeometry args={[0.16, 1.2, 0.62]} />
        <meshStandardMaterial color={STEEL} roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh castShadow position={[-0.15, 2.12, 0]}>
        <boxGeometry args={[0.66, 0.16, 0.5]} />
        <meshStandardMaterial color={STEEL} roughness={0.45} metalness={0.5} />
      </mesh>
      <mesh position={[-0.15, 2.21, 0]}>
        <boxGeometry args={[0.46, 0.03, 0.4]} />
        <meshStandardMaterial map={hazardTexture()} roughness={0.6} />
      </mesh>
      <group ref={ram} position={[0.02, 1.78, 0]}>
        <mesh castShadow position={[0, 0.17, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.4, 12]} />
          <meshStandardMaterial color="#d0d6da" metalness={1} roughness={0.2} />
        </mesh>
        <mesh castShadow>
          <boxGeometry args={[0.42, 0.08, 0.38]} />
          <meshStandardMaterial color={DARK} roughness={0.4} metalness={0.6} />
        </mesh>
      </group>
      <mesh position={[-0.31, 1.6, 0.25]}>
        <sphereGeometry args={[0.05, 10, 8]} />
        <meshStandardMaterial ref={glow} color="#3ecf8e" emissive="#3ecf8e" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

/** Packing station: bench, a gantry with a tape roll, a stack of flat cartons. */
function Packer({ tile }: { tile: Tile }) {
  const roll = useRef<THREE.Mesh>(null);
  useFrame((_, d) => {
    if (roll.current && tile.state === "working") roll.current.rotation.x += d * 12;
  });
  return (
    <group position={[tile.x, 0, tile.z]}>
      {[-0.42, 0.42].map((x) => (
        <mesh key={x} castShadow position={[x, 1.25, -0.3]}>
          <boxGeometry args={[0.07, 0.7, 0.07]} />
          <meshStandardMaterial color="#e07a1f" roughness={0.5} />
        </mesh>
      ))}
      <mesh castShadow position={[0, 1.6, -0.3]}>
        <boxGeometry args={[0.92, 0.08, 0.1]} />
        <meshStandardMaterial color="#e07a1f" roughness={0.5} />
      </mesh>
      <mesh ref={roll} castShadow position={[0, 1.48, -0.18]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.1, 0.1, 0.16, 16]} />
        <meshStandardMaterial color="#c99a5b" roughness={0.6} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <mesh key={i} castShadow position={[0.3, 0.94 + i * 0.025, -0.28]} rotation-y={i * 0.08}>
          <boxGeometry args={[0.3, 0.02, 0.3]} />
          <meshStandardMaterial color="#b9844d" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function LabelerSign({ tile }: { tile: Tile }) {
  const color = DOCK_COLORS[tile.color!];
  const tex = useMemo(() => signTexture(tile.color!.toUpperCase(), color), [tile.color, color]);
  return (
    <group position={[tile.x, 0, tile.z + 0.42]}>
      <mesh castShadow position={[0, 0.55, 0]}>
        <boxGeometry args={[0.06, 1.1, 0.06]} />
        <meshStandardMaterial color={DARK} />
      </mesh>
      <mesh position={[0, 1.15, 0.035]}>
        <planeGeometry args={[0.8, 0.25]} />
        <meshStandardMaterial map={tex} emissive={color} emissiveIntensity={0.25} />
      </mesh>
    </group>
  );
}

// ---------- GLB stations (inside Suspense) ----------

function Model({
  url,
  footprint,
  height,
  position,
  rotationY = 0,
}: {
  url: string;
  footprint?: number | undefined;
  height?: number | undefined;
  position: [number, number, number];
  rotationY?: number;
}) {
  const fitted = useFitted(url, { footprint, height });
  const obj = useMemo(() => fitted.object.clone(true), [fitted]);
  return <primitive object={obj} position={position} rotation-y={rotationY} />;
}

export function StationModels({ game }: { game: Game }) {
  return (
    <group>
      {game.tiles.map((t) => {
        const k = `${t.x},${t.z}`;
        const p: [number, number, number] = [t.x, 0, t.z];
        switch (t.kind) {
          case "conveyor":
          case "spawner": {
            const d = t.dir ?? { dx: 1, dz: 0 };
            return (
              <Model
                key={k}
                url={MODELS.conveyor}
                footprint={1}
                position={p}
                rotationY={Math.atan2(d.dx, d.dz) + Math.PI / 2}
              />
            );
          }
          case "press":
            return <Press key={k} tile={t} />;
          case "weld":
            return (
              <Model
                key={k}
                url={MODELS.robotArm}
                height={1.05}
                position={[t.x - 0.3, 0.92, t.z - 0.32]}
                rotationY={Math.PI / 4}
              />
            );
          case "assembly":
            return (
              <Model
                key={k}
                url={MODELS.robotArm}
                height={1.05}
                position={[t.x + 0.34, 0.92, t.z - 0.32]}
                rotationY={-Math.PI / 4}
              />
            );
          case "packer":
            return <Packer key={k} tile={t} />;
          case "labeler":
            return (
              <group key={k}>
                <Model url={MODELS.scanner} footprint={0.98} position={p} rotationY={Math.PI / 2} />
                <LabelerSign tile={t} />
              </group>
            );
          case "trash":
            return <Model key={k} url={MODELS.hopper} footprint={0.92} position={p} />;
          default:
            return null;
        }
      })}
      {/* Beacons at the forklift lane ends */}
      <Model url={MODELS.warning} height={1.1} position={[8, 0, 4.42]} />
      <Model url={MODELS.cone} footprint={0.35} position={[14.1, 0, 7.6]} />
      <Model url={MODELS.cone} footprint={0.35} position={[2.2, 0, 7.6]} />
    </group>
  );
}

export function Trucks({ game }: { game: Game }) {
  const truck = useFitted(MODELS.truck, { footprint: 2.6 });
  const van = useFitted(MODELS.delivery, { footprint: 2.4 });
  const docks = useMemo(() => game.tiles.filter((t) => t.kind === "dock"), [game.tiles]);
  const spawners = useMemo(() => game.tiles.filter((t) => t.kind === "spawner"), [game.tiles]);
  const refs = useRef<(THREE.Object3D | null)[]>([]);
  const objs = useMemo(() => docks.map(() => truck.object.clone(true)), [docks, truck]);
  const vans = useMemo(() => spawners.map(() => van.object.clone(true)), [spawners, van]);
  useFrame(() => {
    for (let i = 0; i < docks.length; i++) {
      const d = docks[i]!;
      const o = refs.current[i];
      if (o) o.position.y = Math.sin(d.pulse * Math.PI) * 0.12;
    }
  });
  return (
    <group>
      {docks.map((d, i) => (
        <group key={d.x + "," + d.z} position={[d.x + 1.75, 0, d.z]}>
          <primitive
            ref={(o: THREE.Object3D | null) => (refs.current[i] = o)}
            object={objs[i]!}
            rotation-y={Math.PI / 2}
          />
          <mesh position={[0.2, 1.62, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[1.6, 0.7]} />
            <meshStandardMaterial color={DOCK_COLORS[d.color!]} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {spawners.map((s, i) => (
        <primitive
          key={s.x + "," + s.z}
          object={vans[i]!}
          position={[s.x - 1.7, 0, s.z + 0.15]}
          rotation-y={Math.PI / 2}
        />
      ))}
    </group>
  );
}
