import { useMemo } from "react";
import type { PairResult, ScenarioResult } from "@/lab/types";

interface Props {
  result: ScenarioResult;
  labelFor: (id: string) => string;
  onSelect: (aId: string, bId: string) => void;
}

/**
 * Renders an A-side (rows) × B-side (cols) win-rate heatmap.
 * Cell color: red (A loses) → gray (draw) → green (A wins).
 */
export function WinMatrix({ result, labelFor, onSelect }: Props) {
  const aIds = result.scenario.variantsA.map((v) => v.id);
  const bIds = result.scenario.variantsB.map((v) => v.id);

  const lookup = useMemo(() => {
    const m = new Map<string, PairResult>();
    for (const p of result.pairs) m.set(`${p.variantAId}__${p.variantBId}`, p);
    return m;
  }, [result.pairs]);

  function colorFor(winA: number, drawPct: number): string {
    // winA in 0..100 (A's win rate)
    // -50..0..+50 axis from 0 to 100
    const t = (winA - 50) / 50; // -1..+1
    if (Math.abs(t) < 0.05) {
      // near-balanced — soft gray with a draw tint
      return `rgba(140,140,160,${0.25 + drawPct / 200})`;
    }
    if (t > 0) return `rgba(16,185,129,${0.18 + Math.min(0.65, t * 0.65)})`;
    return `rgba(239,68,68,${0.18 + Math.min(0.65, -t * 0.65)})`;
  }

  return (
    <div className="bg-white/[0.03] border border-white/10 rounded p-4 overflow-auto">
      <p className="text-xs text-white/50 mb-3">
        Rows = Side A (home). Cells show A's win-rate %. Click a cell for full pair detail.
      </p>
      <div
        className="inline-grid gap-px bg-white/5 p-px rounded"
        style={{
          gridTemplateColumns: `auto repeat(${bIds.length}, minmax(72px, 1fr))`,
        }}
      >
        <div className="px-2 py-1 text-xs text-white/40">A \ B</div>
        {bIds.map((bId) => (
          <div
            key={`h-${bId}`}
            className="px-2 py-1 text-xs text-white/70 bg-black/30 font-medium text-center"
            title={bId}
          >
            {labelFor(bId)}
          </div>
        ))}

        {aIds.map((aId) => (
          <Row
            key={`r-${aId}`}
            aId={aId}
            label={labelFor(aId)}
            bIds={bIds}
            lookup={lookup}
            onSelect={onSelect}
            colorFor={colorFor}
          />
        ))}
      </div>

      <Legend />
    </div>
  );
}

function Row({
  aId,
  label,
  bIds,
  lookup,
  onSelect,
  colorFor,
}: {
  aId: string;
  label: string;
  bIds: string[];
  lookup: Map<string, PairResult>;
  onSelect: (a: string, b: string) => void;
  colorFor: (winA: number, drawPct: number) => string;
}) {
  return (
    <>
      <div
        className="px-2 py-1 text-xs text-white/70 bg-black/30 font-medium flex items-center"
        title={aId}
      >
        {label}
      </div>
      {bIds.map((bId) => {
        const pair = lookup.get(`${aId}__${bId}`);
        if (!pair) {
          return (
            <div
              key={`c-${aId}-${bId}`}
              className="bg-black/20 text-white/20 text-xs flex items-center justify-center"
            >
              –
            </div>
          );
        }
        const winA = pair.matches > 0 ? (pair.teamA.wins / pair.matches) * 100 : 0;
        const winB = pair.matches > 0 ? (pair.teamB.wins / pair.matches) * 100 : 0;
        const drawPct = pair.matches > 0 ? (pair.draws / pair.matches) * 100 : 0;
        const bg = colorFor(winA, drawPct);
        return (
          <button
            key={`c-${aId}-${bId}`}
            onClick={() => onSelect(aId, bId)}
            className="px-2 py-2 text-xs hover:outline hover:outline-1 hover:outline-white/40 transition-all"
            style={{ background: bg }}
            title={`A ${winA.toFixed(1)}% / D ${drawPct.toFixed(1)}% / B ${winB.toFixed(1)}%`}
          >
            <div className="font-bold text-white">{winA.toFixed(0)}%</div>
            <div className="text-[10px] text-white/70">D {drawPct.toFixed(0)}%</div>
          </button>
        );
      })}
    </>
  );
}

function Legend() {
  const stops = [0, 25, 50, 75, 100];
  return (
    <div className="flex items-center gap-2 mt-3 text-[10px] text-white/50">
      <span>A loses</span>
      <div className="flex">
        {stops.map((s) => {
          const t = (s - 50) / 50;
          const bg =
            Math.abs(t) < 0.05
              ? "rgba(140,140,160,0.4)"
              : t > 0
                ? `rgba(16,185,129,${0.18 + t * 0.65})`
                : `rgba(239,68,68,${0.18 - t * 0.65})`;
          return (
            <div
              key={s}
              className="w-8 h-2 first:rounded-l last:rounded-r"
              style={{ background: bg }}
            />
          );
        })}
      </div>
      <span>A wins</span>
    </div>
  );
}
