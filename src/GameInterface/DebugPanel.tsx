import { useEffect, useState } from "react";
import { onDebugLog, getDebugLog } from "@/GameEngine/Suport/DebugLog";
import type { DebugEntry } from "@/GameEngine/Suport/DebugLog";
import { gameBus } from "@/GameEngine/Infrastructure/EventBus";
import type { GameEvents } from "@/GameEngine/Infrastructure/EventBus";
import type { GameState } from "@/GameEngine/types";
import { JsonView, darkStyles } from "react-json-view-lite";
import "react-json-view-lite/dist/index.css";

const CATEGORY_CLASS: Record<DebugEntry["category"], string> = {
  decision:     "text-cyan-400",
  tackle:       "text-orange-400",
  interception: "text-yellow-400",
  pass:         "text-blue-400",
  shot:         "text-red-400",
  possession:   "text-emerald-400",
  offside:      "text-purple-400",
  dribble:      "text-fuchsia-400",
};

const ACTION_ROWS: { key: keyof Omit<GameEvents['decisionScores'], 'playerName' | 'playerId' | 'best'>; label: string; color: string }[] = [
  { key: 'shoot',   label: 'SHOOT',   color: 'bg-red-500' },
  { key: 'pass',    label: 'PASS',    color: 'bg-blue-500' },
  { key: 'carry',   label: 'CARRY',   color: 'bg-emerald-500' },
  { key: 'dribble', label: 'DRIBBLE', color: 'bg-fuchsia-500' },
];

interface Props {
  gameState?: GameState;
}

export function DebugPanel({ gameState }: Props) {
  const [entries, setEntries] = useState<DebugEntry[]>(getDebugLog);
  const [tab, setTab] = useState<"log" | "state">("log");
  const [scores, setScores] = useState<GameEvents['decisionScores'] | null>(null);

  useEffect(() => onDebugLog(setEntries), []);
  useEffect(() => gameBus.on('decisionScores', setScores), []);

  return (
    <div className="mt-3 card-arcade rounded-xl overflow-hidden flex">

      {/* ── Left: log / state ─────────────────────────────── */}
      <div className="flex-1 min-w-0 border-r border-border">
        <div className="flex items-center border-b border-border">
          {(["log", ...(gameState ? ["state"] : [])] as ("log" | "state")[]).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 text-[10px] font-bold tracking-widest uppercase transition-colors cursor-pointer ${
                tab === t
                  ? "text-foreground border-b-2 border-primary -mb-px"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {t === "log" ? "Debug Log" : "Game State"}
            </button>
          ))}
        </div>

        {tab === "log" ? (
          <div className="h-44 overflow-y-auto py-1.5 font-mono">
            {entries.map(e => (
              <div key={e.id} className="flex gap-2 px-3 py-px text-[11px] leading-relaxed">
                <span className="text-muted-foreground/40 shrink-0 w-14">
                  {new Date(e.time).toISOString().slice(17, 23)}
                </span>
                <span className={`shrink-0 w-20 font-bold ${CATEGORY_CLASS[e.category]}`}>
                  {e.category.toUpperCase()}
                </span>
                <span className="text-foreground/70">{e.message}</span>
              </div>
            ))}
          </div>
        ) : gameState ? (
          <div className="h-44 overflow-y-auto px-2 py-1.5 text-[11px]">
            <JsonView data={gameState} style={darkStyles} />
          </div>
        ) : null}
      </div>

      {/* ── Right: live decision scores ───────────────────── */}
      <div className="w-52 shrink-0 flex flex-col">
        <div className="px-3 py-1.5 border-b border-border text-[10px] font-bold tracking-widest uppercase text-muted-foreground">
          Decision Scores
        </div>
        <div className="flex-1 flex flex-col justify-center px-3 py-2 gap-2">
          {scores ? (
            <>
              <div className="text-[11px] font-semibold text-foreground/80 truncate mb-1">
                {scores.playerName}
              </div>
              {ACTION_ROWS.map(({ key, label, color }) => {
                const val = scores[key] as number;
                const isBest = scores.best === key;
                return (
                  <div key={key} className="flex items-center gap-2">
                    <span className={`text-[10px] w-12 font-bold shrink-0 ${isBest ? 'text-foreground' : 'text-muted-foreground'}`}>
                      {label}
                    </span>
                    <div className="flex-1 h-1.5 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-75 ${isBest ? color : 'bg-white/20'}`}
                        style={{ width: `${Math.min(100, val * 100).toFixed(1)}%` }}
                      />
                    </div>
                    <span className={`text-[10px] w-8 text-right tabular-nums shrink-0 ${isBest ? 'text-foreground' : 'text-muted-foreground/60'}`}>
                      {(val * 100).toFixed(0)}%
                    </span>
                  </div>
                );
              })}
            </>
          ) : (
            <span className="text-[11px] text-muted-foreground/40">waiting…</span>
          )}
        </div>
      </div>

    </div>
  );
}
