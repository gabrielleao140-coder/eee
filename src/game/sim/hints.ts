// In-game teaching: what the team and each player should do next.
// Pure TypeScript — no React, no three.js — so the rules are unit-testable.
import { cleaningHint } from "./cleaning";
import { T } from "./constants";
import type { Game } from "./game";
import { PRODUCT_LABEL, RECIPES, isComponent, isProduct } from "./items";
import { logisticsHints, nearestTargetPosition } from "./logistics";
import { tutorialHint, tutorialTarget } from "./tutorial";
import type { ComponentKind, Player, Tile } from "./types";
import { TERMINAL_POINT } from "./warehouseWorld";

export interface Hint {
  /** null = a warning for the whole team; otherwise the player it talks to. */
  player: number | null;
  text: string;
  tone: "info" | "warn";
}

export type EventTargetKind =
  | "panel"
  | "oil"
  | "press_sucata"
  | "press_trash"
  | "press_carcaca"
  | "fefo"
  | "truck_window"
  | "transport"
  | "tutorial";

export interface EventTarget {
  kind: EventTargetKind;
  x: number;
  z: number;
  label: string;
}

export const EVENT_COLORS: Record<EventTargetKind, string> = {
  panel: "#fbbf24",
  oil: "#c084fc",
  press_sucata: "#f87171",
  press_trash: "#ef4444",
  press_carcaca: "#fb923c",
  fefo: "#38bdf8",
  truck_window: "#fb923c",
  transport: "#f43f5e",
  tutorial: "#facc15",
};

export const FEFO_WARN_SECONDS = 30;
export const TRUCK_WINDOW_WARN_SECONDS = 30;
export const TRANSPORT_WARN_SECONDS = 25;

/** Shown while the countdown runs: how to read the board. */
export const START_TIP =
  "Cada pedido pede um produto numa cor de doca. Mãos vazias operam solda, montagem e embaladora.";

const COMPONENT_LABEL: Record<ComponentKind, string> = {
  carcaca: "carcaça",
  placa_soldada: "placa soldada",
  bateria: "bateria",
};

function nearestTile(g: Game, x: number, z: number, pred: (t: Tile) => boolean): Tile | null {
  let best: Tile | null = null;
  let bestDist = Infinity;
  for (const t of g.tiles) {
    if (!pred(t)) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

function hasPowerIssue(g: Game): boolean {
  return g.extra.blackout > 0 || g.extra.zones.some((z) => z.state === "apagada");
}

function carriedWarehouseCargoId(g: Game, playerId: number): number {
  const s = g.logistics;
  const w = s.workers[playerId];
  if (!w) return -1;
  if (w.carrying >= 0) return w.carrying;
  if (w.vehicle === "empilhadeira" && s.forklift.driver === playerId) return s.forklift.cargo;
  if (w.jack >= 0) return s.jacks[w.jack]?.cargo ?? -1;
  return -1;
}

/**
 * Current most urgent event target for `playerId`, in strict priority order:
 * 1. Power outage or extinguished luminaire -> electrical panel ("Ligar o quadro")
 * 2. Oil spill -> nearest active spill ("Limpar óleo")
 * 3. Jammed press / sucata (player holding sucata -> trash; else -> sucata) or overheating carcaça -> press
 * 4. Phases 2 & 3 -> expiring FEFO pallet, closing truck window, or cargo losing transport
 * Returns null when no urgent event is active.
 */
export function eventTargets(g: Game, playerId: number): EventTarget | null {
  if (g.phase !== "playing") return null;
  if (g.training) return tutorialTarget(g);
  const p = g.players.find((pl) => pl.id === playerId) ?? g.players[playerId];
  if (!p) return null;

  // 1. Luminária apagada ou apagão geral -> quadro de energia
  if (hasPowerIssue(g)) {
    const panel = nearestTile(g, p.pos.x, p.pos.z, (t) => t.kind === "panel");
    if (panel) return { kind: "panel", x: panel.x, z: panel.z, label: "Ligar o quadro" };
  }

  // 2. Óleo no chão -> poça mais próxima
  const activeOil = g.oil.filter((o) => o.t > 0);
  if (activeOil.length > 0) {
    const available = activeOil.filter((o) => o.cleaner === undefined || o.cleaner === p.id);
    const pool = available.length > 0 ? available : activeOil;
    let bestOil = pool[0]!;
    let bestDist = Math.hypot(bestOil.x - p.pos.x, bestOil.z - p.pos.z);
    for (let i = 1; i < pool.length; i++) {
      const o = pool[i]!;
      const d = Math.hypot(o.x - p.pos.x, o.z - p.pos.z);
      if (d < bestDist) {
        bestDist = d;
        bestOil = o;
      }
    }
    return { kind: "oil", x: bestOil.x, z: bestOil.z, label: "Limpar óleo" };
  }

  // 3. Prensa travada (sucata) ou carcaça virando sucata
  if (p.held?.kind === "sucata") {
    const trash = nearestTile(g, p.pos.x, p.pos.z, (t) => t.kind === "trash");
    if (trash) return { kind: "press_trash", x: trash.x, z: trash.z, label: "Levar à lixeira" };
  }
  const jammedPress = nearestTile(
    g,
    p.pos.x,
    p.pos.z,
    (t) => t.kind === "press" && (t.state === "jammed" || t.item?.kind === "sucata"),
  );
  if (jammedPress) {
    return { kind: "press_sucata", x: jammedPress.x, z: jammedPress.z, label: "Tirar sucata" };
  }
  let floorSucata: { x: number; z: number } | null = null;
  let floorDist = Infinity;
  for (const it of g.items.values()) {
    if (!it.onFloor || it.kind !== "sucata") continue;
    const d = Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z);
    if (d < floorDist) {
      floorDist = d;
      floorSucata = { x: it.pos.x, z: it.pos.z };
    }
  }
  if (floorSucata) {
    return { kind: "press_sucata", x: floorSucata.x, z: floorSucata.z, label: "Pegar sucata" };
  }
  const warnPress = nearestTile(
    g,
    p.pos.x,
    p.pos.z,
    (t) => t.kind === "press" && t.item?.kind === "carcaca" && t.overtime >= T.PRESS_WARN,
  );
  if (warnPress) {
    return { kind: "press_carcaca", x: warnPress.x, z: warnPress.z, label: "Tirar carcaça" };
  }

  // 4. Fase 2 (Armazém)
  if (g.level.mode === "warehouse") {
    const s = g.logistics;
    const d = s.delivery;

    const urgentWarehouseOrder =
      [...d.warehouseOrders]
        .filter((o) => o.timeLeft <= TRUCK_WINDOW_WARN_SECONDS)
        .sort((a, b) => a.timeLeft - b.timeLeft)[0] ?? null;

    const activePallets = s.cargo
      .filter(
        (c) =>
          c.size === "palete" &&
          c.status !== "expedido" &&
          c.status !== "em_transito" &&
          c.deadline > 0,
      )
      .sort((a, b) => a.deadline - b.deadline || a.id - b.id);
    const firstFefo = activePallets[0] ?? null;
    const urgentFefo =
      firstFefo && firstFefo.deadline - g.time <= FEFO_WARN_SECONDS ? firstFefo : null;

    if (!urgentWarehouseOrder && !urgentFefo) return null;

    const nav = nearestTargetPosition(g, p.id);
    const orderRem = urgentWarehouseOrder ? urgentWarehouseOrder.timeLeft : Infinity;
    const fefoRem = urgentFefo ? urgentFefo.deadline - g.time : Infinity;

    const pickTerminalOrder = (): EventTarget | null => {
      if (!urgentWarehouseOrder) return null;
      return {
        kind: "truck_window",
        x: TERMINAL_POINT.x,
        z: TERMINAL_POINT.z,
        label: "Expedir no Terminal",
      };
    };

    const pickFefo = (): EventTarget | null => {
      if (!urgentFefo) return null;
      if (nav) {
        return {
          kind: "fefo",
          x: nav.x,
          z: nav.z,
          label: "Palete FEFO",
        };
      }
      let targetCargo = urgentFefo;
      if (urgentFefo.slot >= 0) {
        const slot = s.slots[urgentFefo.slot];
        if (slot && slot.kind === "bloco") {
          const blockers = s.slots
            .filter(
              (q) =>
                q.kind === "bloco" &&
                q.product === slot.product &&
                q.col === slot.col &&
                q.cargo >= 0 &&
                (q.depth < slot.depth || (q.depth === slot.depth && q.level > slot.level)),
            )
            .sort((a, b) => a.depth - b.depth || b.level - a.level);
          const blockerCargo = blockers[0]
            ? s.cargo.find((c) => c.id === blockers[0]!.cargo)
            : undefined;
          if (blockerCargo) targetCargo = blockerCargo;
        }
      }
      return { kind: "fefo", x: targetCargo.x, z: targetCargo.z, label: "Palete FEFO" };
    };

    if (nav && urgentFefo && fefoRem <= orderRem) return pickFefo();
    if (orderRem <= fefoRem && urgentWarehouseOrder) return pickTerminalOrder();
    return pickFefo();
  }

  return null;
}

/**
 * The component that completes an assembly bench holding `have`.
 * A pending order decides which one the team actually wants.
 */
export function wantedComponent(g: Game, have: ComponentKind): ComponentKind | null {
  for (const o of g.orders) {
    const [a, b] = RECIPES[o.product];
    if (a === have) return b;
    if (b === have) return a;
  }
  for (const [a, b] of Object.values(RECIPES)) {
    if (a === have) return b;
    if (b === have) return a;
  }
  return null;
}

/** Team-wide hazards, most urgent first. Only one is shown at a time. */
function sharedHint(g: Game): Hint | null {
  if (g.extra.blackout > 0)
    return { player: null, text: "Apagão geral! Religue o quadro elétrico", tone: "warn" };
  if (g.extra.zones.some((z) => z.state === "apagada"))
    return { player: null, text: "Luminária apagada! Religue o quadro elétrico", tone: "warn" };
  if (g.tiles.some((t) => t.kind === "press" && t.state === "jammed"))
    return { player: null, text: "Prensa travada! Leve a sucata à lixeira", tone: "warn" };
  if (
    g.tiles.some(
      (t) => t.kind === "press" && t.item?.kind === "carcaca" && t.overtime >= T.PRESS_WARN,
    )
  )
    return { player: null, text: "Carcaça virando sucata — tire da prensa!", tone: "warn" };
  if (!g.door.open)
    return { player: null, text: "Porta automática fechada — espere abrir", tone: "info" };
  const runOver = g.players.some(
    (p) => Math.hypot(p.pos.x - g.forklift.x, p.pos.z - g.forklift.z) < 2.2,
  );
  if (runOver)
    return { player: null, text: "Empilhadeira chegando — saia da faixa amarela", tone: "warn" };
  if (g.oil.length)
    return { player: null, text: "Óleo no chão: limpe a poça para não escorregar", tone: "warn" };
  return null;
}

/** The next move for one player, based on what they carry. */
export function playerHint(g: Game, p: Player, localControls = false): string {
  const clean = cleaningHint(g, p, localControls);
  if (clean) return clean;
  const held = p.held;
  if (held) {
    switch (held.kind) {
      case "chapa":
        return "Leve a chapa à prensa";
      case "placa":
        return "Solde a placa na bancada de solda";
      case "bateria":
        return "Monte com a bateria na bancada";
      case "carcaca":
        return "Monte a carcaça na bancada";
      case "placa_soldada":
        return "Monte a placa soldada na bancada";
      case "sucata":
        return "Jogue a sucata na lixeira";
      case "caixa":
        return held.label ? `Despache na doca ${held.label}` : "Etiquete a caixa na cor do pedido";
      default:
        return isProduct(held.kind)
          ? `Produto pronto — embale (${PRODUCT_LABEL[held.kind]})`
          : "Leve o item à bancada";
    }
  }

  // Empty hands: point at whatever the line is waiting for.
  const bench = g.tiles.find(
    (t) => t.kind === "assembly" && !!t.item && !t.item2 && isComponent(t.item.kind),
  );
  if (bench?.item && isComponent(bench.item.kind)) {
    const need = wantedComponent(g, bench.item.kind);
    if (need) return `Montagem espera ${COMPONENT_LABEL[need]} — traga uma`;
  }
  const done = g.tiles.find(
    (t) => t.kind === "assembly" && !!t.item && !t.item2 && isProduct(t.item.kind),
  );
  if (done?.item && isProduct(done.item.kind))
    return `Pegue o ${PRODUCT_LABEL[done.item.kind]} pronto da montagem`;
  if (g.tiles.some((t) => t.kind === "weld" && t.item?.kind === "placa_soldada"))
    return "Pegue a placa soldada da bancada";
  if (g.tiles.some((t) => t.kind === "packer" && !!t.item && isProduct(t.item.kind)))
    return "Opere a embaladora (de mãos vazias)";
  if (g.tiles.some((t) => (t.kind === "conveyor" || t.kind === "spawner") && !!t.item))
    return "Pegue matéria-prima na esteira";
  for (const it of g.items.values()) if (it.onFloor) return "Pegue o item caído no chão";
  return "Espere a esteira trazer matéria-prima";
}

/** What the HUD shows this frame: at most one team warning, plus one step per player. */
export function nextHints(g: Game, focusPlayer?: number, localControls = false): Hint[] {
  if (g.training) {
    const stepText = tutorialHint(g);
    const out: Hint[] = stepText ? [{ player: null, text: stepText, tone: "info" }] : [];
    const p = g.players[0];
    if (p && (focusPlayer === undefined || focusPlayer === 0)) {
      const pHint =
        g.level.mode && g.level.mode !== "production"
          ? logisticsHints(g, 0, localControls)[0]?.text
          : playerHint(g, p, localControls);
      if (pHint) out.push({ player: 0, text: pHint, tone: "info" });
    }
    return out;
  }
  if (g.level.mode && g.level.mode !== "production") {
    const base = logisticsHints(g, focusPlayer, localControls);
    if (g.phase !== "playing") return base;
    const out: Hint[] = [];
    if (g.extra.blackout > 0) {
      out.push({ player: null, text: "Apagão geral! Religue o quadro elétrico", tone: "warn" });
    } else if (g.extra.zones.some((z) => z.state === "apagada")) {
      out.push({
        player: null,
        text: "Luminária apagada! Religue o quadro elétrico",
        tone: "warn",
      });
    }
    for (const h of base) {
      if (h.player === null) {
        if (out.length === 0) out.push(h);
        continue;
      }
      const et = eventTargets(g, h.player);
      if (et && et.kind !== "panel") {
        const prefix = et.label;
        out.push({
          player: h.player,
          text: h.text.includes(prefix) ? h.text : `${prefix} · ${h.text}`,
          tone: "warn",
        });
      } else {
        out.push(h);
      }
    }
    return out;
  }
  if (g.phase !== "playing") return [{ player: null, text: START_TIP, tone: "info" }];
  const out: Hint[] = [];
  const shared = sharedHint(g);
  if (shared) out.push(shared);
  for (const p of g.players) {
    if (focusPlayer !== undefined && p.id !== focusPlayer) continue;
    out.push({ player: p.id, text: playerHint(g, p, localControls), tone: "info" });
  }
  return out;
}
