import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { T } from "../sim/constants";
import { type Game, manualTime } from "../sim/game";
import type { Tile } from "../sim/types";
import { runtime } from "./runtime";
import { iconTexture, oilTexture } from "./textures";

const MACHINES = new Set(["press", "weld", "assembly", "packer", "labeler"]);

function MachineFx({ tile }: { tile: Tile }) {
  const bar = useRef<THREE.Group>(null);
  const fill = useRef<THREE.Mesh>(null);
  const fillMat = useRef<THREE.MeshBasicMaterial>(null);
  const icon = useRef<THREE.Sprite>(null);
  const warnTex = useMemo(() => iconTexture("warn"), []);
  const jamTex = useMemo(() => iconTexture("jam"), []);
  const iconMat = useRef<THREE.SpriteMaterial>(null);
  const lastColor = useRef("");
  const lastTex = useRef<THREE.Texture | null>(null);

  useFrame((state) => {
    const g = runtime.game;
    if (!g || !bar.current || !fill.current || !fillMat.current) return;
    const t = state.clock.elapsedTime;
    let frac = -1;
    let color = "#f2c230";
    if (tile.kind === "press" && tile.item?.kind === "chapa") frac = tile.progress / T.PRESS_TIME;
    else if (tile.kind === "press" && tile.item?.kind === "carcaca") {
      frac = 1 - tile.overtime / T.PRESS_OVERTIME;
      color =
        tile.overtime > T.PRESS_WARN
          ? g.extra.reduced || Math.sin(t * 16) > 0
            ? "#e5483b"
            : "#ff9c8f"
          : "#3ecf8e";
    } else if (tile.kind === "labeler" && tile.item && !tile.item.label)
      frac = tile.progress / T.LABEL_TIME;
    else if (tile.kind !== "press" && tile.kind !== "labeler" && tile.progress > 0)
      frac = tile.progress / manualTime(tile);
    const showBar = frac >= 0 && frac <= 1.001;
    if (bar.current.visible !== showBar) bar.current.visible = showBar;
    if (showBar) {
      const f = Math.max(0.001, Math.min(1, frac));
      fill.current.scale.x = f;
      fill.current.position.x = -0.32 * (1 - f);
      if (color !== lastColor.current) {
        lastColor.current = color;
        fillMat.current.color.set(color);
      }
    }
    if (icon.current && iconMat.current) {
      const warn =
        tile.kind === "press" && tile.item?.kind === "carcaca" && tile.overtime > T.PRESS_WARN;
      const jam = tile.state === "jammed" && tile.item?.kind === "sucata";
      const showIcon = warn || jam;
      if (icon.current.visible !== showIcon) icon.current.visible = showIcon;
      if (showIcon) {
        const nextTex = jam ? jamTex : warnTex;
        if (nextTex !== lastTex.current) {
          lastTex.current = nextTex;
          iconMat.current.map = nextTex;
        }
        icon.current.position.y = 1.75 + Math.sin(t * 6) * 0.06;
        icon.current.scale.setScalar(0.42 + (warn ? Math.sin(t * 16) * 0.04 : 0));
      }
    }
  });

  return (
    <group position={[tile.x, 0, tile.z]}>
      <Billboard position={[0, 1.45, 0]}>
        <group ref={bar}>
          <mesh>
            <planeGeometry args={[0.72, 0.14]} />
            <meshBasicMaterial color="#15181b" />
          </mesh>
          <mesh ref={fill} position={[0, 0, 0.001]}>
            <planeGeometry args={[0.64, 0.08]} />
            <meshBasicMaterial ref={fillMat} color="#f2c230" />
          </mesh>
        </group>
      </Billboard>
      <sprite ref={icon} position={[0, 1.75, 0]} visible={false}>
        <spriteMaterial ref={iconMat} map={warnTex} depthTest={false} />
      </sprite>
    </group>
  );
}

function OilFx() {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const tex = useMemo(() => oilTexture(), []);
  const ringGeo = useMemo(() => new THREE.RingGeometry(0.42, 0.54, 28), []);
  const ringMats = useMemo(
    () =>
      [0, 1, 2].map(
        () =>
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: { uProgress: { value: 0 } },
            vertexShader: `
              varying vec2 vLocal;
              void main() {
                vLocal = position.xy;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uProgress;
              varying vec2 vLocal;
              void main() {
                float angle = atan(vLocal.x, vLocal.y);
                float frac = mod(angle / 6.2831853 + 1.0, 1.0);
                if (frac <= uProgress) {
                  gl_FragColor = vec4(0.243, 0.812, 0.557, 0.95);
                } else {
                  gl_FragColor = vec4(0.082, 0.094, 0.106, 0.72);
                }
              }
            `,
          }),
      ),
    [],
  );
  useFrame(() => {
    const g = runtime.game;
    if (!g) return;
    for (let i = 0; i < 3; i++) {
      const m = refs.current[i];
      const ring = ringRefs.current[i];
      const o = g.oil[i];
      if (m) {
        const show = Boolean(o);
        if (m.visible !== show) m.visible = show;
        if (o) {
          m.position.set(o.x, 0.012, o.z);
          m.scale.setScalar(Math.max(0.02, 1 - (o.cleanProgress ?? 0) * 0.95));
          (m.material as THREE.MeshStandardMaterial).opacity = 1;
        }
      }
      if (ring) {
        const progress = o ? Math.max(0, Math.min(1, o.cleanProgress ?? 0)) : 0;
        const showRing = Boolean(o && progress > 0);
        if (ring.visible !== showRing) ring.visible = showRing;
        if (showRing && o) {
          ring.position.set(o.x, 0.024, o.z);
          const u = ringMats[i]?.uniforms["uProgress"];
          if (u) u.value = progress;
        }
      }
    }
  });
  return (
    <group>
      {ringMats.map((ringMat, i) => (
        <group key={i}>
          <mesh
            ref={(m) => (refs.current[i] = m)}
            rotation={[-Math.PI / 2, 0, i]}
            visible={false}
            renderOrder={2}
          >
            <planeGeometry args={[1.25, 1.25]} />
            <meshStandardMaterial
              map={tex}
              transparent
              roughness={0.05}
              metalness={0.6}
              depthWrite={false}
            />
          </mesh>
          <mesh
            ref={(m) => (ringRefs.current[i] = m)}
            geometry={ringGeo}
            material={ringMat}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
            renderOrder={3}
          />
        </group>
      ))}
    </group>
  );
}

export function Fx({ game }: { game: Game }) {
  return (
    <group>
      {game.tiles
        .filter((t) => MACHINES.has(t.kind))
        .map((t) => (
          <MachineFx key={t.x + "," + t.z} tile={t} />
        ))}
      <OilFx />
    </group>
  );
}
