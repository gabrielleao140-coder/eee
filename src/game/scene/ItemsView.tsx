import { useFrame } from "@react-three/fiber";
import { Suspense, useRef } from "react";
import type * as THREE from "three";
import { useUI } from "../store";
import type { ItemKind, LabelColor, ProductKind } from "../sim/types";
import { ItemMesh } from "./ItemMesh";
import { runtime } from "./runtime";

function ItemView({
  id,
  kind,
  product,
  label,
}: {
  id: number;
  kind: ItemKind;
  product?: ProductKind | undefined;
  label?: LabelColor | null | undefined;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    const g = runtime.game;
    const it = g?.items.get(id);
    const o = ref.current;
    if (!o) return;
    if (!it) {
      if (o.visible) o.visible = false;
      return;
    }
    if (!o.visible) o.visible = true;
    o.position.set(it.pos.x, it.pos.y, it.pos.z);
    o.rotation.y = it.onFloor ? (id * 1.7) % Math.PI : 0;
    if (!it.onFloor && it.pos.y > 0.6 && it.pos.y < 0.8) {
      // carried: tiny bob
      o.position.y += Math.sin(state.clock.elapsedTime * 10 + id) * 0.01;
    }
  });
  return (
    <group ref={ref} scale={1.15}>
      <ItemMesh kind={kind} product={product} label={label} />
    </group>
  );
}

export function ItemsView() {
  const keys = useUI((s) => s.itemKeys);
  return (
    <Suspense fallback={null}>
      {keys.map((k) => {
        const [id, kind, product, label] = k.split(":");
        return (
          <ItemView
            key={k}
            id={Number(id)}
            kind={(kind ?? "chapa") as ItemKind}
            product={(product || undefined) as ProductKind | undefined}
            label={(label || null) as LabelColor | null}
          />
        );
      })}
    </Suspense>
  );
}

export function itemKeysOf(): string[] {
  const g = runtime.game;
  if (!g) return [];
  return [...g.items.values()].map((i) => `${i.id}:${i.kind}:${i.product ?? ""}:${i.label ?? ""}`);
}
