import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useRef } from "react";
import * as THREE from "three";
import { EVENT_COLORS, eventTargets, type EventTarget } from "../sim/hints";
import { useUI } from "../store";
import { runtime } from "./runtime";

function createLabelTexture(label: string, color: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 72;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "rgba(17, 21, 26, 0.92)";
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;

  const r = 10;
  const x = 6;
  const y = 6;
  const w = canvas.width - 12;
  const h = canvas.height - 12;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label.toUpperCase(), canvas.width / 2, canvas.height / 2 + 1, w - 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

interface SlotRefs {
  root: THREE.Group | null;
  arrow: THREE.Group | null;
  ring: THREE.Mesh | null;
  ringMat: THREE.MeshBasicMaterial | null;
  coneMat: THREE.MeshStandardMaterial | null;
  shaftMat: THREE.MeshStandardMaterial | null;
  labelMat: THREE.SpriteMaterial | null;
  lastKey: string;
}

function makeSlotRefs(): SlotRefs {
  return {
    root: null,
    arrow: null,
    ring: null,
    ringMat: null,
    coneMat: null,
    shaftMat: null,
    labelMat: null,
    lastKey: "",
  };
}

export function EventArrowView({ lowFx, splitActive }: { lowFx: boolean; splitActive: boolean }) {
  const slots = useRef<SlotRefs[]>([
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
    makeSlotRefs(),
  ]);
  const texCache = useRef<Map<string, THREE.CanvasTexture>>(new Map());

  useEffect(() => {
    const cache = texCache.current;
    return () => {
      for (const tex of cache.values()) tex.dispose();
      cache.clear();
    };
  }, []);

  const applySlot = useCallback(
    (slotIdx: number, target: EventTarget | null, elapsed: number, reduced: boolean) => {
      const s = slots.current[slotIdx];
      if (!s?.root) return;
      if (!target) {
        s.root.visible = false;
        return;
      }

      const color = EVENT_COLORS[target.kind];
      s.root.visible = true;
      s.root.position.set(target.x, 0, target.z);

      const bounce = reduced ? 0 : Math.sin(elapsed * 5.2) * 0.18;
      const emissiveIntensity = reduced ? 1.15 : 1.2 + Math.sin(elapsed * 6) * 0.28;

      if (s.arrow) {
        s.arrow.position.y = 2.35 + bounce;
        s.arrow.rotation.y = reduced ? 0 : elapsed * 1.8;
      }
      if (s.ring) {
        const ringScale = reduced ? 1 : 1 + Math.sin(elapsed * 5.2) * 0.08;
        s.ring.scale.set(ringScale, ringScale, 1);
      }

      const key = `${target.kind}:${target.label}`;
      if (s.lastKey !== key) {
        s.lastKey = key;
        s.ringMat?.color.set(color);
        if (s.coneMat) {
          s.coneMat.color.set(color);
          s.coneMat.emissive.set(color);
        }
        if (s.shaftMat) {
          s.shaftMat.color.set(color);
          s.shaftMat.emissive.set(color);
        }
        if (s.labelMat) {
          let tex = texCache.current.get(key);
          if (!tex) {
            const created = createLabelTexture(target.label, color);
            if (created) {
              texCache.current.set(key, created);
              tex = created;
            }
          }
          if (tex) {
            s.labelMat.map = tex;
            s.labelMat.needsUpdate = true;
          }
        }
      }

      if (s.coneMat) s.coneMat.emissiveIntensity = emissiveIntensity;
      if (s.shaftMat) s.shaftMat.emissiveIntensity = emissiveIntensity;
    },
    [],
  );

  const applySplitViewer = useCallback(
    (viewerIdx: number, elapsed: number) => {
      const g = runtime.game;
      if (!g || !runtime.splitActive) return;
      const reduced = lowFx || g.extra.reduced;
      const target = eventTargets(g, viewerIdx);
      applySlot(0, target, elapsed, reduced);
      for (let i = 1; i < 4; i++) applySlot(i, null, elapsed, reduced);
    },
    [applySlot, lowFx],
  );

  useEffect(() => {
    runtime.viewportHooks.add(applySplitViewer);
    return () => {
      runtime.viewportHooks.delete(applySplitViewer);
    };
  }, [applySplitViewer]);

  useFrame((state) => {
    const g = runtime.game;
    if (!g) {
      for (let i = 0; i < 4; i++) applySlot(i, null, 0, true);
      return;
    }
    if (splitActive || runtime.splitActive) return;

    const elapsed = state.clock.elapsedTime;
    const reduced = lowFx || g.extra.reduced;
    const ui = useUI.getState();

    if (ui.onlineRole !== null) {
      applySlot(0, eventTargets(g, ui.viewPlayer), elapsed, reduced);
      for (let i = 1; i < 4; i++) applySlot(i, null, elapsed, reduced);
      return;
    }

    if (g.level.mode === "warehouse") {
      const focusIdx =
        g.logistics.truck.driver >= 0
          ? g.logistics.truck.driver
          : g.logistics.forklift.driver >= 0
            ? g.logistics.forklift.driver
            : 0;
      applySlot(0, eventTargets(g, focusIdx), elapsed, reduced);
      for (let i = 1; i < 4; i++) applySlot(i, null, elapsed, reduced);
      return;
    }

    const unique: EventTarget[] = [];
    const seen = new Set<string>();
    for (const p of g.players) {
      const t = eventTargets(g, p.id);
      if (!t) continue;
      const sig = `${t.kind}:${Math.round(t.x * 10)}:${Math.round(t.z * 10)}`;
      if (seen.has(sig)) continue;
      seen.add(sig);
      unique.push(t);
    }
    for (let i = 0; i < 4; i++) {
      applySlot(i, unique[i] ?? null, elapsed, reduced);
    }
  });

  return (
    <group>
      {[0, 1, 2, 3].map((i) => (
        <group
          key={i}
          ref={(el) => {
            slots.current[i]!.root = el;
          }}
          visible={false}
          renderOrder={10}
        >
          <mesh
            ref={(el) => {
              slots.current[i]!.ring = el;
            }}
            position={[0, 0.04, 0]}
            rotation-x={-Math.PI / 2}
          >
            <ringGeometry args={[0.42, 0.56, 24]} />
            <meshBasicMaterial
              ref={(el) => {
                slots.current[i]!.ringMat = el;
              }}
              color="#fbbf24"
              transparent
              opacity={0.85}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
          <group
            ref={(el) => {
              slots.current[i]!.arrow = el;
            }}
            position={[0, 2.35, 0]}
          >
            <mesh position={[0, -0.25, 0]} rotation-x={Math.PI}>
              <coneGeometry args={[0.32, 0.54, 6]} />
              <meshStandardMaterial
                ref={(el) => {
                  slots.current[i]!.coneMat = el;
                }}
                color="#fbbf24"
                emissive="#fbbf24"
                emissiveIntensity={1.2}
                roughness={0.25}
                metalness={0.1}
                toneMapped={false}
              />
            </mesh>
            <mesh position={[0, 0.24, 0]}>
              <cylinderGeometry args={[0.09, 0.09, 0.5, 6]} />
              <meshStandardMaterial
                ref={(el) => {
                  slots.current[i]!.shaftMat = el;
                }}
                color="#fbbf24"
                emissive="#fbbf24"
                emissiveIntensity={1.2}
                roughness={0.25}
                metalness={0.1}
                toneMapped={false}
              />
            </mesh>
            <sprite position={[0, 0.85, 0]} scale={[2.3, 0.54, 1]}>
              <spriteMaterial
                ref={(el) => {
                  slots.current[i]!.labelMat = el;
                }}
                transparent
                depthWrite={false}
                depthTest={false}
                toneMapped={false}
              />
            </sprite>
          </group>
        </group>
      ))}
    </group>
  );
}
