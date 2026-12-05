import type { Game } from "../sim/game";
import type { EventTargetKind } from "../sim/hints";

export interface EdgeArrowSlot {
  active: boolean;
  offScreen: boolean;
  player: number;
  kind: EventTargetKind;
  label: string;
  color: string;
  leftPct: number;
  topPct: number;
  angleDeg: number;
}

function makeEdgeSlot(player: number): EdgeArrowSlot {
  return {
    active: false,
    offScreen: false,
    player,
    kind: "panel",
    label: "",
    color: "#fbbf24",
    leftPct: 50,
    topPct: 50,
    angleDeg: 0,
  };
}

/** The live game for the current run. Scene components read it inside useFrame. */
export const runtime: {
  game: Game | null;
  lookX: number;
  lookY: number;
  playerLooks: { x: number; y: number }[];
  splitActive: boolean;
  viewportHooks: Set<(viewerIdx: number, elapsedTime: number) => void>;
  edgeArrows: EdgeArrowSlot[];
} = {
  game: null,
  lookX: 0,
  lookY: 0,
  playerLooks: [
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
    { x: 0, y: 0 },
  ],
  splitActive: false,
  viewportHooks: new Set(),
  edgeArrows: [makeEdgeSlot(0), makeEdgeSlot(1), makeEdgeSlot(2), makeEdgeSlot(3)],
};

export function clearEdgeArrows() {
  for (const slot of runtime.edgeArrows) {
    slot.active = false;
    slot.offScreen = false;
  }
}

export { DOCK_COLORS, PLAYER_COLORS } from "../colors";

let cachedPerfFlag: boolean | null = null;

export function isPerfEnabled(): boolean {
  if (cachedPerfFlag !== null) return cachedPerfFlag;
  if (typeof window === "undefined") return false;
  cachedPerfFlag = new URLSearchParams(window.location.search).get("perf") === "1";
  return cachedPerfFlag;
}
