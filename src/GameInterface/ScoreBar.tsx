import type { MatchPhase } from "@/GameEngine/types";

const HALF_DURATION = 2700;

function formatMatchClock(matchTime: number, matchPhase: MatchPhase): string {
  if (matchPhase === "preMatch") return "00:00";
  if (matchPhase === "halfTime") return "HT";
  if (matchPhase === "matchEnd") return "FT";

  const halfOffset = matchPhase === "secondHalf" ? 45 : 0;
  const rawMinutes = matchTime / 60;
  const clampedMin = Math.min(Math.floor(rawMinutes), 45);
  const displayMin = halfOffset + clampedMin;
  const stoppage = rawMinutes > 45 ? Math.ceil(rawMinutes - 45) : 0;
  const displaySec = Math.floor(matchTime % 60);

  if (stoppage > 0) {
    return `${displayMin}+${stoppage}`;
  }
  return `${String(displayMin).padStart(2, "0")}:${String(displaySec).padStart(2, "0")}`;
}

export function ScoreBar({
  scoreA,
  scoreB,
  matchTime,
  matchPhase,
}: {
  scoreA: number;
  scoreB: number;
  matchTime: number;
  matchPhase: MatchPhase;
}) {
  const clockStr = formatMatchClock(matchTime, matchPhase);
  const isSpecial = matchPhase === "halfTime" || matchPhase === "matchEnd";

  return (
    <div className="flex items-center gap-4">
      <div className="flex items-center gap-3">
        <span className="font-bold text-foreground">Team A</span>
        <div className="w-3 h-3 rounded-full bg-blue-500" />
      </div>

      <span className="text-3xl font-black font-display text-blue-400">{scoreA}</span>

      <div
        className={`px-4 py-1.5 rounded-lg border transition-colors ${
          isSpecial
            ? "border-primary/50 bg-primary/10 text-foreground"
            : "border-border bg-secondary/50 text-foreground"
        }`}
      >
        <span className="font-display font-bold text-lg tracking-wider">{clockStr}</span>
      </div>

      <span className="text-3xl font-black font-display text-red-400">{scoreB}</span>

      <div className="flex items-center gap-3">
        <div className="w-3 h-3 rounded-full bg-red-500" />
        <span className="font-bold text-foreground">Team B</span>
      </div>
    </div>
  );
}
