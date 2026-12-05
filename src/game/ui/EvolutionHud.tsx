import { useState } from "react";
import { ChevronDown, ChevronUp, Coins, Footprints, Hand, ShieldCheck } from "lucide-react";
import { PLAYER_COLORS } from "../colors";
import { useUI } from "../store";
import { EPI_LEVELS } from "../epi";

export function EvolutionHud() {
  const e = useUI((s) => s.hud.evolution);
  const splitActive = useUI((s) => Boolean(s.hud.logistics?.splitActive));
  const trainingMode = useUI((s) => s.trainingMode || Boolean(s.hud.tutorial));
  const [open, setOpen] = useState(false);
  if (!e || splitActive || trainingMode) return null;
  const [contract, ...rest] = e.missions;
  return (
    <>
      <div className="absolute bottom-12 left-3 w-44 rounded-md bg-background/85 px-2 py-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1 font-display text-base font-bold text-primary">
            <Coins className="h-3.5 w-3.5" /> {e.coins}
          </span>
          <button
            aria-label={open ? "Recolher missões" : "Ver missões"}
            className="pointer-events-auto rounded p-0.5 text-muted-foreground hover:text-foreground"
            onClick={() => setOpen(!open)}
          >
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>
        </div>
        {contract && (
          <div className="flex items-center justify-between gap-2 text-foreground">
            <span>Contrato</span>
            <span className="tabular font-bold">
              {contract.current}/{contract.target}
            </span>
          </div>
        )}
        <div className="mt-0.5 flex gap-2">
          {rest.map((m) => (
            <span
              key={m.id}
              title={m.name}
              className={`font-bold ${m.failed ? "text-destructive" : m.complete ? "text-success" : "text-muted-foreground"}`}
            >
              {m.id === rest[0]?.id ? "Efic." : "Seg."} {m.failed ? "✗" : "✓"}
            </span>
          ))}
        </div>
        {open && (
          <div className="mt-1 space-y-0.5 border-t border-border pt-1 text-muted-foreground">
            {e.missions.map((m) => (
              <div key={m.id} className="flex justify-between gap-2">
                <span className="truncate">{m.name}</span>
                <span>{m.failed ? "✗" : m.complete ? "✓" : `${m.current}/${m.target}`}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="absolute bottom-12 right-3 grid max-w-[46%] grid-cols-2 gap-1 text-xs sm:flex sm:flex-wrap">
        {e.workers.map((w, i) => (
          <div key={i} className="rounded-md bg-background/85 px-2 py-1">
            <div className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: PLAYER_COLORS[i] }} />
              <strong
                className="max-w-20 truncate font-display text-sm"
                style={{ color: PLAYER_COLORS[i] }}
              >
                {w.name}
              </strong>
            </div>
            <div className="flex gap-1.5">
              {(
                [
                  ["luvas", Hand],
                  ["mascara", ShieldCheck],
                  ["botas", Footprints],
                ] as const
              ).map(([slot, Icon]) => (
                <span
                  key={slot}
                  title={`${slot}: ${EPI_LEVELS[w.equipment[slot]]}`}
                  className={`flex items-center ${w.equipment[slot] ? "text-success" : "text-destructive"}`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {w.equipment[slot] || ""}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
