import { useEffect, useState } from "react";
import { onDebugLog, getDebugLog } from "@/GameEngine/Suport/DebugLog";
import type { DebugEntry } from "@/GameEngine/Suport/DebugLog";
import type { GameState } from "@/GameEngine/types";
import { JsonView, darkStyles } from "react-json-view-lite";
import "react-json-view-lite/dist/index.css";

const CATEGORY_CLASS: Record<DebugEntry["category"], string> = {
  decision:     "text-muted-foreground",
  tackle:       "text-orange-400",
  interception: "text-yellow-400",
  pass:         "text-blue-400",
  shot:         "text-red-400",
  possession:   "text-emerald-400",
  offside:      "text-purple-400",
  dribble:      "text-fuchsia-400",
};

interface Props {
  gameState?: GameState;
}

export function DebugPanel({ gameState }: Props) {
  const [entries, setEntries] = useState<DebugEntry[]>(getDebugLog);
  const [tab, setTab] = useState<"log" | "state">("log");

  useEffect(() => onDebugLog(setEntries), []);

  return (
    <div className="mt-3 card-arcade rounded-xl overflow-hidden">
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
  );
}
