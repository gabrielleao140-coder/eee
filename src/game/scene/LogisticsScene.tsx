import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useUI } from "../store";
import { isSplitScreenActive } from "./splitLayout";
import {
  MODAL_COLORS,
  fefoHighlightCargo,
  targetAlignmentInfo,
  warehouseVehiclePrompt,
  type LogisticsCargo,
  type PalletJack,
} from "../sim/logistics";
import {
  PRODUCT_BLOCK_LETTER,
  PRODUCT_COLOR_NAME,
  PRODUCT_COLORS,
  PRODUCT_LABEL,
  PRODUCT_SYMBOL,
} from "../sim/items";
import type { Game } from "../sim/game";
import type { ProductKind } from "../sim/types";
import {
  BLOCK_GROUPS,
  HALL,
  HALL_WALL,
  RACK_CORRIDORS,
  RACK_TILES,
  WAREHOUSE_COLUMNS,
  ZONE_LIST,
  ZONES,
  zoneCenter,
  type ZoneId,
} from "../sim/warehouseWorld";
import {
  concreteTexture,
  floorBadgeTexture,
  grainTexture,
  palletSideTexture,
  signTexture,
} from "./textures";
import { Instances, WarehouseWorld, type Part } from "./WarehouseWorld";
import { runtime } from "./runtime";

const STEEL = "#34434a";
const ORANGE = "#e8871a";
const WOOD = "#9a6840";
const BOX = "#c98a4b";

const ZONE_COLORS: Record<ZoneId, string> = {
  recebimento: MODAL_COLORS.ferroviario,
  bloco: MODAL_COLORS.aeroviario,
  portaPaletes: MODAL_COLORS.maritimo,
  expedicao: MODAL_COLORS.rodoviario,
};

function BoxPart({
  position,
  size,
  color = STEEL,
  roughness = 0.65,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color?: string;
  roughness?: number;
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        roughness={roughness}
        metalness={color === STEEL ? 0.45 : 0.05}
      />
    </mesh>
  );
}

function AreaSign({
  text,
  color,
  position,
  width = 3,
}: {
  text: string;
  color: string;
  position: [number, number, number];
  width?: number;
}) {
  const texture = useMemo(() => signTexture(text, "#1b2429", color), [text, color]);
  return (
    <sprite position={position} scale={[width, width * 0.28, 1]}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

function FloorBadge({
  letter,
  subtitle,
  color,
  position,
  size = 2.1,
}: {
  letter: string;
  subtitle: string;
  color: string;
  position: [number, number, number];
  size?: number;
}) {
  const texture = useMemo(
    () => floorBadgeTexture(letter, subtitle, color),
    [letter, subtitle, color],
  );
  return (
    <mesh rotation-x={-Math.PI / 2} position={position}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
  );
}

function WarehouseShell({ splitActive }: { splitActive: boolean }) {
  const floor = useMemo(() => concreteTexture(), []);
  const grain = useMemo(() => grainTexture([16, 10]), []);
  const hallW = HALL_WALL.east - HALL_WALL.west + 1;
  const hallD = HALL_WALL.south - HALL_WALL.north + 1;
  const hallCenterX = (HALL_WALL.west + HALL_WALL.east) / 2;
  const hallCenterZ = (HALL_WALL.north + HALL_WALL.south) / 2;

  const parts = useMemo(() => {
    const p: Part[] = [];
    const add = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) =>
      p.push({ x, y, z, w, h, d, color });

    // Paredes norte, sul e oeste sólidas; parede leste panorâmica (guarda-corpo + vidro).
    const wallH = 2.8;
    add(hallCenterX, wallH / 2, HALL_WALL.north, hallW, wallH, 0.28, STEEL);
    add(hallCenterX, wallH / 2, HALL_WALL.south, hallW, wallH, 0.28, STEEL);
    add(HALL_WALL.west, wallH / 2, hallCenterZ, 0.28, wallH, hallD, STEEL);

    // Guarda-corpo baixo + viga superior na fachada leste para ver a Área de Modais.
    add(HALL_WALL.east, 0.22, hallCenterZ, 0.3, 0.44, hallD, STEEL);
    add(HALL_WALL.east, 1.02, hallCenterZ, 0.14, 0.09, hallD, ZONE_COLORS.expedicao);
    add(HALL_WALL.east, 2.74, hallCenterZ, 0.28, 0.16, hallD, STEEL);
    for (let z = HALL.z0; z <= HALL.z1; z += 5) {
      add(HALL_WALL.east, wallH / 2, z, 0.16, wallH, 0.16, "#4b5b63");
    }

    // Colunas de apoio internas e pilastras ao longo das paredes sólidas do HALL.
    for (const col of WAREHOUSE_COLUMNS) {
      add(col.x, 1.8, col.z, 0.68, 3.6, 0.68, STEEL);
      add(col.x, 0.22, col.z, 0.74, 0.44, 0.74, ZONE_COLORS.expedicao);
    }
    for (let x = HALL.x0; x <= HALL.x1; x += 10) {
      add(x, 1.75, HALL_WALL.north + 0.1, 0.4, 3.5, 0.4, "#4b5b63");
      add(x, 1.75, HALL_WALL.south - 0.1, 0.4, 3.5, 0.4, "#4b5b63");
    }
    for (let z = HALL.z0; z <= HALL.z1; z += 10) {
      add(HALL_WALL.west + 0.1, 1.75, z, 0.4, 3.5, 0.4, "#4b5b63");
    }

    // Faixas de sinalização no contorno de cada zona.
    for (const zone of ZONE_LIST) {
      const color = ZONE_COLORS[zone.id];
      const cx = (zone.x0 + zone.x1) / 2;
      const cz = (zone.z0 + zone.z1) / 2;
      const w = zone.x1 - zone.x0 + 1;
      const d = zone.z1 - zone.z0 + 1;
      add(cx, 0.018, zone.z0 - 0.45, w, 0.025, 0.16, color);
      add(cx, 0.018, zone.z1 + 0.45, w, 0.025, 0.16, color);
      add(zone.x0 - 0.45, 0.018, cz, 0.16, 0.025, d, color);
      add(zone.x1 + 0.45, 0.018, cz, 0.16, 0.025, d, color);
    }

    // Marcações das posições de piso dos 3 blocos LIFO (2 colunas × 3 profundidades por produto).
    for (const block of BLOCK_GROUPS) {
      for (const x of block.cols) {
        for (const z of block.depths) {
          add(x, 0.02, z - 0.52, 1.05, 0.02, 0.08, block.color);
          add(x, 0.02, z + 0.52, 1.05, 0.02, 0.08, block.color);
          add(x - 0.5, 0.02, z, 0.08, 0.02, 1.05, block.color);
          add(x + 0.5, 0.02, z, 0.08, 0.02, 1.05, block.color);
        }
      }
    }

    // Estantes porta-paletes e faixas coloridas por corredor (amarelo, azul, verde).
    for (const c of RACK_CORRIDORS) {
      add(
        (ZONES.portaPaletes.x0 + ZONES.portaPaletes.x1) / 2,
        0.018,
        (c.corridorZ0 + c.corridorZ1) / 2,
        ZONES.portaPaletes.x1 - ZONES.portaPaletes.x0 - 1,
        0.02,
        0.22,
        c.color,
      );
    }
    for (const rack of RACK_TILES) {
      for (const px of [-0.45, 0.45])
        for (const pz of [-0.44, 0.44]) add(rack.x + px, 1.05, rack.z + pz, 0.07, 2.1, 0.07, STEEL);
      for (const y of [0.22, 1.08, 1.92]) add(rack.x, y, rack.z, 1, 0.09, 1, rack.color);
      add(rack.x, 0.09, rack.z, 0.92, 0.12, 0.92, "#6c4b32");
    }

    return p;
  }, [hallCenterX, hallCenterZ, hallD, hallW]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[hallCenterX, -0.02, hallCenterZ]} receiveShadow>
        <planeGeometry args={[hallW, hallD]} />
        <meshStandardMaterial map={floor} color="#9aa7a8" roughnessMap={grain} roughness={0.95} />
      </mesh>
      <WarehouseWorld splitActive={splitActive} />
      <Instances parts={parts} />
      {/* Painel de vidro panorâmico ao longo da parede leste */}
      <mesh position={[HALL_WALL.east, 1.56, hallCenterZ]}>
        <boxGeometry args={[0.06, 2.22, hallD - 0.3]} />
        <meshStandardMaterial
          color="#bfe8f7"
          transparent
          opacity={0.18}
          roughness={0.08}
          metalness={0.25}
          depthWrite={false}
        />
      </mesh>
      {ZONE_LIST.map((zone) => {
        const center = zoneCenter(zone);
        const w = zone.x1 - zone.x0 + 1;
        const d = zone.z1 - zone.z0 + 1;
        const color = ZONE_COLORS[zone.id];
        return (
          <group key={zone.id}>
            <mesh rotation-x={-Math.PI / 2} position={[center.x, 0.012, center.z]}>
              <planeGeometry args={[w, d]} />
              <meshStandardMaterial color={color} transparent opacity={0.14} />
            </mesh>
            <AreaSign
              text={zone.name.toUpperCase()}
              color={color}
              position={[center.x, 3.85, center.z]}
              width={6.2}
            />
          </group>
        );
      })}
      {BLOCK_GROUPS.map((block) => {
        const cx = (block.cols[0] + block.cols[1]) / 2;
        return (
          <group key={block.product}>
            <mesh rotation-x={-Math.PI / 2} position={[cx, 0.014, block.depths[1]]}>
              <planeGeometry args={[2.5, 4.6]} />
              <meshStandardMaterial color={block.color} transparent opacity={0.22} />
            </mesh>
            <FloorBadge
              letter={block.letter}
              subtitle={PRODUCT_LABEL[block.product].toUpperCase()}
              color={block.color}
              position={[cx, 0.024, block.depths[0] + 1.35]}
              size={2.1}
            />
            <AreaSign
              text={`BLOCO ${block.letter} ${PRODUCT_SYMBOL[block.product]} ${PRODUCT_LABEL[block.product].toUpperCase()}`}
              color={block.color}
              position={[cx, 2.55, block.depths[2] - 0.5]}
              width={4.2}
            />
          </group>
        );
      })}
      {RACK_CORRIDORS.map((corridor) => {
        const letter = PRODUCT_BLOCK_LETTER[corridor.product];
        const symbol = PRODUCT_SYMBOL[corridor.product];
        const midZ = (corridor.corridorZ0 + corridor.corridorZ1) / 2;
        const midX = (ZONES.portaPaletes.x0 + ZONES.portaPaletes.x1) / 2;
        return (
          <group key={corridor.product}>
            <mesh rotation-x={-Math.PI / 2} position={[midX, 0.014, midZ]}>
              <planeGeometry args={[ZONES.portaPaletes.x1 - ZONES.portaPaletes.x0 + 0.5, 2.7]} />
              <meshStandardMaterial color={corridor.color} transparent opacity={0.2} />
            </mesh>
            <FloorBadge
              letter={letter}
              subtitle={corridor.colorName.toUpperCase()}
              color={corridor.color}
              position={[ZONES.portaPaletes.x0 + 0.2, 0.024, midZ]}
              size={2.1}
            />
            <FloorBadge
              letter={letter}
              subtitle={PRODUCT_LABEL[corridor.product].toUpperCase()}
              color={corridor.color}
              position={[midX + 1.5, 0.024, midZ]}
              size={2.0}
            />
            <AreaSign
              text={`CORREDOR ${letter} ${symbol} ${PRODUCT_LABEL[corridor.product].toUpperCase()}`}
              color={corridor.color}
              position={[ZONES.portaPaletes.x0 + 3.5, 2.75, corridor.corridorZ0 + 0.6]}
              width={4.6}
            />
          </group>
        );
      })}
    </group>
  );
}

function TargetHighlight() {
  const guideRoot = useRef<THREE.Group>(null);
  const guideMat = useRef<THREE.MeshBasicMaterial>(null);
  const bayRoot = useRef<THREE.Group>(null);
  const bayMat = useRef<THREE.MeshBasicMaterial>(null);
  const palletRing = useRef<THREE.Group>(null);

  const applyForViewer = useCallback((viewerIdx: number, elapsed: number) => {
    const g = runtime.game;
    const gr = guideRoot.current;
    const br = bayRoot.current;
    const pr = palletRing.current;
    if (!g || !gr || !br || !pr) return;
    if (g.level.mode !== "warehouse") {
      gr.visible = false;
      br.visible = false;
      pr.visible = false;
      return;
    }
    const ui = useUI.getState();
    let idx = viewerIdx;
    if (!runtime.splitActive && ui.onlineRole === null) {
      if (g.logistics.forklift.driver >= 0) {
        idx = g.logistics.forklift.driver;
      } else {
        const jackOwner = g.logistics.jacks.find((j) => j.owner >= 0)?.owner;
        idx = jackOwner !== undefined && jackOwner >= 0 ? jackOwner : 0;
      }
    }
    const target = targetAlignmentInfo(g, idx);
    if (!target) {
      gr.visible = false;
      br.visible = false;
      pr.visible = false;
      return;
    }
    const pulse = g.extra.reduced ? 1 : 1 + Math.sin(elapsed * 6) * 0.08;
    const highlightColor = target.valid ? "#3ecf8e" : "#ef4444";

    gr.visible = true;
    gr.position.set(target.x, 0.045, target.z);
    gr.scale.set(pulse, 1, pulse);
    if (guideMat.current) {
      guideMat.current.color.set(highlightColor);
      guideMat.current.opacity = target.valid ? (target.aligned ? 0.95 : 0.72) : 0.9;
    }

    br.visible = true;
    br.position.set(target.slotX, target.slotY, target.slotZ);
    if (bayMat.current) {
      bayMat.current.color.set(highlightColor);
      bayMat.current.opacity = target.valid ? (target.aligned ? 0.52 : 0.24) : 0.48;
    }

    pr.visible = target.valid && target.aligned;
    if (pr.visible) {
      pr.position.set(target.cargoX, 0.048, target.cargoZ);
      pr.scale.set(pulse, 1, pulse);
    }
  }, []);

  useEffect(() => {
    runtime.viewportHooks.add(applyForViewer);
    return () => {
      runtime.viewportHooks.delete(applyForViewer);
    };
  }, [applyForViewer]);

  useFrame((state) => {
    if (!runtime.splitActive) applyForViewer(useUI.getState().viewPlayer, state.clock.elapsedTime);
  });
  return (
    <group>
      <group ref={guideRoot} visible={false}>
        <mesh rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.45, 0.65, 24]} />
          <meshBasicMaterial ref={guideMat} color="#3ecf8e" transparent opacity={0.72} />
        </mesh>
      </group>
      <group ref={bayRoot} visible={false}>
        <mesh rotation-x={-Math.PI / 2}>
          <planeGeometry args={[1.08, 0.98]} />
          <meshBasicMaterial ref={bayMat} color="#3ecf8e" transparent opacity={0.24} />
        </mesh>
      </group>
      <group ref={palletRing} visible={false}>
        <mesh rotation-x={-Math.PI / 2}>
          <ringGeometry args={[0.52, 0.72, 28]} />
          <meshBasicMaterial color="#3ecf8e" transparent opacity={0.95} />
        </mesh>
      </group>
    </group>
  );
}

const CHEVRON_COUNT = 5;

function FloorGuideLine() {
  const lineMesh = useRef<THREE.Mesh>(null);
  const lineMat = useRef<THREE.MeshBasicMaterial>(null);
  const chevrons = useRef<(THREE.Mesh | null)[]>([]);
  const chevMats = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  const applyForViewer = useCallback((viewerIdx: number, elapsed: number) => {
    const g = runtime.game;
    const lm = lineMesh.current;
    if (!g || !lm) return;
    if (g.level.mode !== "warehouse") {
      lm.visible = false;
      for (const c of chevrons.current) if (c) c.visible = false;
      return;
    }
    const ui = useUI.getState();
    let idx = viewerIdx;
    if (!runtime.splitActive && ui.onlineRole === null) {
      if (g.logistics.forklift.driver >= 0) idx = g.logistics.forklift.driver;
      else {
        const jackOwner = g.logistics.jacks.find((j) => j.owner >= 0)?.owner;
        idx = jackOwner !== undefined && jackOwner >= 0 ? jackOwner : 0;
      }
    }
    const target = targetAlignmentInfo(g, idx);
    if (!target) {
      lm.visible = false;
      for (const c of chevrons.current) if (c) c.visible = false;
      return;
    }
    const dx = target.slotX - target.cargoX;
    const dz = target.slotZ - target.cargoZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.7) {
      lm.visible = false;
      for (const c of chevrons.current) if (c) c.visible = false;
      return;
    }
    const yaw = Math.atan2(dx, dz);
    const col = target.valid ? "#3ecf8e" : "#ef4444";

    lm.visible = true;
    lm.position.set((target.cargoX + target.slotX) / 2, 0.036, (target.cargoZ + target.slotZ) / 2);
    lm.rotation.set(0, yaw, 0);
    lm.scale.set(1, 1, Math.max(0.2, dist - 0.5));
    if (lineMat.current) lineMat.current.color.set(col);

    const phaseOffset = g.extra.reduced ? 0 : (elapsed * 0.9) % 1;
    for (let i = 0; i < CHEVRON_COUNT; i++) {
      const ch = chevrons.current[i];
      if (!ch) continue;
      const frac = ((i + phaseOffset) / CHEVRON_COUNT) * 0.86 + 0.08;
      ch.visible = dist > 1.3;
      ch.position.set(target.cargoX + dx * frac, 0.045, target.cargoZ + dz * frac);
      ch.rotation.set(Math.PI / 2, 0, -yaw);
      const mat = chevMats.current[i];
      if (mat) mat.color.set(col);
    }
  }, []);

  useEffect(() => {
    runtime.viewportHooks.add(applyForViewer);
    return () => {
      runtime.viewportHooks.delete(applyForViewer);
    };
  }, [applyForViewer]);

  useFrame((state) => {
    if (!runtime.splitActive) applyForViewer(useUI.getState().viewPlayer, state.clock.elapsedTime);
  });

  return (
    <group>
      <mesh ref={lineMesh} visible={false}>
        <boxGeometry args={[0.14, 0.015, 1]} />
        <meshBasicMaterial ref={lineMat} color="#3ecf8e" transparent opacity={0.55} />
      </mesh>
      {Array.from({ length: CHEVRON_COUNT }, (_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            chevrons.current[i] = el;
          }}
          visible={false}
        >
          <coneGeometry args={[0.22, 0.34, 3]} />
          <meshBasicMaterial
            ref={(m) => {
              chevMats.current[i] = m;
            }}
            color="#3ecf8e"
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}
    </group>
  );
}

function FefoHighlight() {
  const ring = useRef<THREE.Mesh>(null);
  const sprite = useRef<THREE.Sprite>(null);
  const lastMode = useRef<string>("");
  const badge = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 360;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);
  useEffect(() => () => badge.texture.dispose(), [badge]);

  useFrame((state) => {
    const g = runtime.game;
    const r = ring.current;
    const sp = sprite.current;
    if (!g || !r || !sp) return;
    const info = fefoHighlightCargo(g);
    if (!info) {
      r.visible = false;
      sp.visible = false;
      return;
    }
    const pulse = g.extra.reduced ? 1 : 1 + Math.sin(state.clock.elapsedTime * 5.5) * 0.1;
    r.visible = true;
    r.position.set(info.x, 0.055, info.z);
    r.scale.set(pulse, 1, pulse);

    sp.visible = true;
    sp.position.set(info.x, info.y + 1.15, info.z);
    const sig = `${info.storedOnce ? "ship" : "store"}:${info.product}`;
    if (lastMode.current !== sig && badge.ctx) {
      lastMode.current = sig;
      const { ctx, canvas, texture } = badge;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "rgba(12, 24, 34, 0.94)";
      ctx.beginPath();
      ctx.roundRect(6, 6, canvas.width - 12, canvas.height - 12, 16);
      ctx.fill();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.font = '900 32px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        info.storedOnce ? "1º FEFO · EXPEDIR" : "1º FEFO · ARMAZENAR",
        canvas.width / 2,
        canvas.height / 2 + 2,
        canvas.width - 28,
      );
      texture.needsUpdate = true;
    }
  });

  return (
    <group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} visible={false}>
        <ringGeometry args={[0.56, 0.78, 28]} />
        <meshBasicMaterial color="#38bdf8" transparent opacity={0.92} />
      </mesh>
      <sprite ref={sprite} visible={false} scale={[1.85, 0.48, 1]} renderOrder={9}>
        <spriteMaterial map={badge.texture} transparent depthWrite={false} />
      </sprite>
    </group>
  );
}

function VehicleContextPrompt() {
  const sprite = useRef<THREE.Sprite>(null);
  const lastKey = useRef("");
  const badge = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 112;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { canvas, ctx, texture };
  }, []);

  useEffect(() => {
    return () => {
      badge.texture.dispose();
    };
  }, [badge]);

  const applyForViewer = useCallback(
    (viewerIdx: number) => {
      const g = runtime.game;
      const sp = sprite.current;
      if (!g || !sp) return;
      const ui = useUI.getState();
      if (g.level.mode !== "warehouse" || ui.screen !== "game" || ui.paused || ui.tutorial) {
        sp.visible = false;
        return;
      }
      let idx = viewerIdx;
      if (!runtime.splitActive && ui.onlineRole === null) {
        if (g.logistics.forklift.driver >= 0) {
          idx = g.logistics.forklift.driver;
        } else {
          const jackOwner = g.logistics.jacks.find((j) => j.owner >= 0)?.owner;
          idx = jackOwner !== undefined && jackOwner >= 0 ? jackOwner : 0;
        }
      }
      const prompt = warehouseVehiclePrompt(g, idx, ui.onlineRole !== null);
      const w = g.logistics.workers[idx];
      if (!prompt || !w) {
        sp.visible = false;
        return;
      }
      if (w.vehicle === "empilhadeira") {
        const f = g.logistics.forklift;
        sp.position.set(f.x + Math.sin(f.heading) * 1.35, 1.55, f.z + Math.cos(f.heading) * 1.35);
      } else if (w.jack >= 0) {
        const j = g.logistics.jacks[w.jack];
        if (!j) {
          sp.visible = false;
          return;
        }
        sp.position.set(j.x + Math.sin(j.heading) * 0.4, 1.15, j.z + Math.cos(j.heading) * 0.4);
      } else {
        sp.visible = false;
        return;
      }

      const nextKey = `${prompt.tone}:${prompt.text}`;
      if (lastKey.current !== nextKey && badge.ctx) {
        lastKey.current = nextKey;
        const { ctx, canvas, texture } = badge;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        const bg =
          prompt.tone === "warn"
            ? "rgba(38, 16, 20, 0.92)"
            : prompt.tone === "ready"
              ? "rgba(14, 34, 28, 0.92)"
              : "rgba(22, 28, 34, 0.9)";
        const border =
          prompt.tone === "warn" ? "#ef4444" : prompt.tone === "ready" ? "#3ecf8e" : "#f2c230";
        const fg =
          prompt.tone === "warn" ? "#fecaca" : prompt.tone === "ready" ? "#a7f3d0" : "#f8fafc";

        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(10, 10, canvas.width - 20, canvas.height - 20, 20);
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.fillStyle = fg;
        ctx.font =
          prompt.text.length > 34
            ? '800 30px "Inter", system-ui, sans-serif'
            : '800 34px "Inter", system-ui, sans-serif';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(prompt.text, canvas.width / 2, canvas.height / 2 + 2, canvas.width - 52);
        texture.needsUpdate = true;
      }
      sp.visible = true;
    },
    [badge],
  );

  useEffect(() => {
    runtime.viewportHooks.add(applyForViewer);
    return () => {
      runtime.viewportHooks.delete(applyForViewer);
    };
  }, [applyForViewer]);

  useFrame(() => {
    if (!runtime.splitActive) applyForViewer(useUI.getState().viewPlayer);
  });

  return (
    <sprite ref={sprite} visible={false} scale={[2.15, 0.38, 1]} renderOrder={10}>
      <spriteMaterial map={badge.texture} transparent depthWrite={false} depthTest={false} />
    </sprite>
  );
}

function MiniProductTop({ product }: { product: ProductKind }) {
  if (product === "lanterna") {
    return (
      <group position={[0, 0.64, 0]}>
        <mesh rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.08, 0.08, 0.28, 10]} />
          <meshStandardMaterial color={PRODUCT_COLORS.lanterna} roughness={0.35} />
        </mesh>
        <mesh position={[0.16, 0, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.12, 0.08, 0.09, 10]} />
          <meshStandardMaterial color="#e2e8f0" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0.21, 0, 0]} rotation-z={-Math.PI / 2}>
          <circleGeometry args={[0.1, 10]} />
          <meshStandardMaterial color="#fef08a" emissive="#fde047" emissiveIntensity={0.6} />
        </mesh>
      </group>
    );
  }
  if (product === "radio") {
    return (
      <group position={[0, 0.66, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.26, 0.18, 0.14]} />
          <meshStandardMaterial color={PRODUCT_COLORS.radio} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.075]}>
          <boxGeometry args={[0.18, 0.11, 0.015]} />
          <meshStandardMaterial color="#1e293b" roughness={0.8} />
        </mesh>
        <mesh position={[0.09, 0.16, 0]}>
          <cylinderGeometry args={[0.012, 0.015, 0.18, 6]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
        </mesh>
      </group>
    );
  }
  return (
    <group position={[0, 0.63, 0]}>
      <mesh castShadow>
        <boxGeometry args={[0.3, 0.1, 0.18]} />
        <meshStandardMaterial color={PRODUCT_COLORS.controle} roughness={0.35} />
      </mesh>
      <mesh position={[-0.08, 0.065, 0]}>
        <cylinderGeometry args={[0.032, 0.032, 0.03, 8]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh position={[0.08, 0.065, 0]}>
        <cylinderGeometry args={[0.032, 0.032, 0.03, 8]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
    </group>
  );
}

function CargoView({
  cargo,
  index,
  splitActive,
}: {
  cargo: LogisticsCargo;
  index: number;
  splitActive: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const tag = useRef<THREE.Group>(null);
  const splitLabel = useRef<THREE.Sprite>(null);
  const text = useRef<HTMLSpanElement>(null);
  const stripMat = useRef<THREE.MeshStandardMaterial>(null);
  const backStripMat = useRef<THREE.MeshStandardMaterial>(null);
  const lastText = useRef("");
  const lastDisplay = useRef<string | null>(null);
  const show = useUI((s) => s.screen === "game" && !s.paused && !s.tutorial) && !splitActive;
  const showSplit = useUI((s) => s.screen === "game" && !s.paused && !s.tutorial) && splitActive;
  const initialColor = cargo.product ? PRODUCT_COLORS[cargo.product] : MODAL_COLORS[cargo.modal];
  const sideTex = useMemo(
    () => (cargo.size === "palete" ? palletSideTexture(cargo.product) : null),
    [cargo.size, cargo.product],
  );
  const shortNameTex = useMemo(() => {
    const label = `[${PRODUCT_BLOCK_LETTER[cargo.product]} ${PRODUCT_SYMBOL[cargo.product]}] ${PRODUCT_LABEL[cargo.product]}`;
    return signTexture(label, "#182026", PRODUCT_COLORS[cargo.product]);
  }, [cargo.product]);

  useFrame(() => {
    const g = runtime.game;
    const c = g?.logistics.cargo[index];
    const o = root.current;
    if (!g || !c || !o) return;
    o.visible = c.status !== "expedido";
    o.position.set(c.x, c.y, c.z);
    const mainColor = PRODUCT_COLORS[c.product];
    if (stripMat.current) stripMat.current.color.set(mainColor);
    if (backStripMat.current) backStripMat.current.color.set(mainColor);
    let near = false;
    for (const p of g.players) {
      const d = Math.hypot(p.pos.x - c.x, p.pos.z - c.z);
      if (d < 4.5) {
        near = true;
        break;
      }
    }
    if (tag.current) tag.current.visible = near;
    if (splitLabel.current) splitLabel.current.visible = near && !c.holder;
    if (text.current) {
      const nextDisplay = near && !c.holder ? "" : "none";
      if (lastDisplay.current !== nextDisplay) {
        lastDisplay.current = nextDisplay;
        text.current.style.display = nextDisplay;
      }
      if (nextDisplay === "") {
        const stateTag =
          c.status === "embarque"
            ? "EMBARQUE AGV"
            : c.status === "em_transito"
              ? "EM TRÂNSITO"
              : c.status === "armazenado"
                ? "ESTOQUE"
                : "ARMAZENAR";
        const nextText = `[${PRODUCT_BLOCK_LETTER[c.product]} ${PRODUCT_SYMBOL[c.product]}] ${PRODUCT_LABEL[c.product]} (${PRODUCT_COLOR_NAME[c.product]}) · ${stateTag}`;
        if (lastText.current !== nextText) {
          lastText.current = nextText;
          text.current.textContent = nextText;
          text.current.style.color = mainColor;
          text.current.style.borderColor = mainColor;
        }
      }
    }
  });
  return (
    <group ref={root}>
      {cargo.size === "palete" && (
        <>
          <BoxPart position={[0, -0.11, 0]} size={[0.9, 0.14, 0.8]} color={WOOD} />
          {[-0.3, 0, 0.3].map((x) => (
            <BoxPart key={x} position={[x, -0.2, 0]} size={[0.14, 0.12, 0.75]} color="#6c4b32" />
          ))}
        </>
      )}
      <BoxPart
        position={[0, cargo.size === "palete" ? 0.25 : 0, 0]}
        size={cargo.size === "palete" ? [0.76, 0.62, 0.66] : [0.55, 0.5, 0.55]}
        color={BOX}
      />
      {cargo.size === "palete" && sideTex ? (
        <>
          <mesh position={[0, 0.26, 0.338]}>
            <planeGeometry args={[0.7, 0.48]} />
            <meshBasicMaterial map={sideTex} />
          </mesh>
          <mesh position={[0, 0.26, -0.338]} rotation-y={Math.PI}>
            <planeGeometry args={[0.7, 0.48]} />
            <meshBasicMaterial map={sideTex} />
          </mesh>
          <mesh position={[0.388, 0.26, 0]} rotation-y={Math.PI / 2}>
            <planeGeometry args={[0.6, 0.48]} />
            <meshBasicMaterial map={sideTex} />
          </mesh>
          <mesh position={[-0.388, 0.26, 0]} rotation-y={-Math.PI / 2}>
            <planeGeometry args={[0.6, 0.48]} />
            <meshBasicMaterial map={sideTex} />
          </mesh>
          <MiniProductTop product={cargo.product} />
        </>
      ) : (
        <>
          <mesh position={[0, 0, 0.28]}>
            <boxGeometry args={[0.38, 0.22, 0.015]} />
            <meshStandardMaterial ref={stripMat} color={initialColor} roughness={0.65} />
          </mesh>
          <mesh position={[0, 0, -0.28]}>
            <boxGeometry args={[0.38, 0.22, 0.015]} />
            <meshStandardMaterial ref={backStripMat} color={initialColor} roughness={0.65} />
          </mesh>
        </>
      )}
      <group ref={tag}>
        {show && (
          <Html
            position={[0, 1.18, 0]}
            center
            zIndexRange={[5, 0]}
            style={{ pointerEvents: "none" }}
          >
            <span
              ref={text}
              className="whitespace-nowrap rounded border bg-background/85 px-1.5 py-0.5 text-[10px] font-bold"
              style={{ borderColor: initialColor, color: initialColor }}
            />
          </Html>
        )}
      </group>
      {showSplit && (
        <sprite ref={splitLabel} visible={false} position={[0, 1.15, 0]} scale={[1.8, 0.46, 1]}>
          <spriteMaterial map={shortNameTex} transparent depthWrite={false} />
        </sprite>
      )}
    </group>
  );
}

function JackView({ jack, index }: { jack: PalletJack; index: number }) {
  const root = useRef<THREE.Group>(null);
  const handle = useRef<THREE.Group>(null);
  const color = jack.product ? PRODUCT_COLORS[jack.product] : ORANGE;

  useFrame(() => {
    const j = runtime.game?.logistics.jacks[index];
    if (!root.current || !j) return;
    root.current.position.set(j.x, 0, j.z);
    root.current.rotation.y = j.heading;
    if (handle.current) handle.current.rotation.x = j.owner >= 0 ? -0.25 : 0;
  });
  return (
    <group ref={root}>
      {[-0.25, 0.25].map((x) => (
        <BoxPart key={x} position={[x, 0.12, 0.45]} size={[0.13, 0.09, 1.25]} color={color} />
      ))}
      <BoxPart position={[0, 0.28, -0.15]} size={[0.65, 0.35, 0.35]} color={color} />
      <group ref={handle} position={[0, 0.28, -0.35]}>
        <BoxPart position={[0, 0.57, 0]} size={[0.07, 1.25, 0.07]} color={STEEL} />
        <BoxPart position={[0, 1.15, 0]} size={[0.55, 0.08, 0.08]} color="#20272b" />
      </group>
      {[-0.3, 0.3].map((x) => (
        <mesh key={x} position={[x, 0.18, -0.25]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.13, 0.13, 0.09, 10]} />
          <meshStandardMaterial color="#171b1d" />
        </mesh>
      ))}
    </group>
  );
}

export function LogisticsScene({ game }: { game: Game }) {
  const cargoKeys = useUI((s) => s.itemKeys);
  const players = useUI((s) => s.players);
  const onlineRole = useUI((s) => s.onlineRole);
  const splitPref = useUI((s) => s.splitScreen);
  const splitActive = isSplitScreenActive(game.level.mode, players, onlineRole, splitPref);
  const jack0 = game.logistics.jacks[0];
  return (
    <group>
      <ambientLight intensity={0.35} />
      <WarehouseShell splitActive={splitActive} />
      <TargetHighlight />
      <FloorGuideLine />
      <FefoHighlight />
      <VehicleContextPrompt />

      {cargoKeys.map((key) => {
        const index = game.logistics.cargo.findIndex((c) => String(c.id) === key);
        const cargo = game.logistics.cargo[index];
        return cargo ? (
          <CargoView key={key} cargo={cargo} index={index} splitActive={splitActive} />
        ) : null;
      })}
      {game.logistics.jacks.map((jack, i) => (
        <JackView key={i} jack={jack} index={i} />
      ))}
      <AreaSign
        text="PALETEIRAS · E"
        color="#e8871a"
        position={[jack0?.x ?? 5, 1.9, jack0?.z ?? 13]}
        width={2.6}
      />
    </group>
  );
}
