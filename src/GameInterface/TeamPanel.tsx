import type { GamePlayer } from "@/GameEngine/types";
import type { PlayerDecision } from "@/GameEngine/Domain/DecisionTree";

export const TEAM_COLORS: Record<string, string> = {
  A: "#2d6cdf",
  B: "#df3b2d",
};

const DECISION_BADGE: Record<PlayerDecision["type"], { label: string; className: string }> = {
  carry:                { label: "CARRY",   className: "text-emerald-400 border-emerald-400" },
  shoot:                { label: "SHOOT",   className: "text-red-400 border-red-400" },
  pass:                 { label: "PASS",    className: "text-blue-400 border-blue-400" },
  dribble:              { label: "DRIBBLE", className: "text-fuchsia-400 border-fuchsia-400" },
  tackle:               { label: "TACKLE",  className: "text-orange-400 border-orange-400" },
  press:                { label: "PRESS",   className: "text-yellow-400 border-yellow-400" },
  support_run:          { label: "RUN",     className: "text-purple-400 border-purple-400" },
  create_space:         { label: "SPACE",   className: "text-pink-400 border-pink-400" },
  hold_shape:           { label: "SHAPE",   className: "text-blue-400 border-blue-400" },
  track_mark:           { label: "MARK",    className: "text-cyan-400 border-cyan-400" },
  cover_pass_lane:      { label: "COVER",   className: "text-violet-400 border-violet-400" },
  step_into_carry_lane: { label: "STEP",    className: "text-red-400 border-red-400" },
  idle:                 { label: "IDLE",    className: "text-muted-foreground/20 border-muted-foreground/20" },
};

function ratingColor(r: number): string {
  if (r >= 7) return "text-emerald-400";
  if (r >= 6.5) return "text-primary";
  if (r >= 6) return "text-yellow-400";
  return "text-red-400";
}

function PlayerRow({
  player,
  isHolder,
  isPassFrom,
  isPassTo,
  decision,
  rating,
  side,
  isSelected,
  onSelect,
}: {
  player:     GamePlayer;
  isHolder:   boolean;
  isPassFrom: boolean;
  isPassTo:   boolean;
  decision?:  PlayerDecision;
  rating?:    number;
  side:       "left" | "right";
  isSelected?: boolean;
  onSelect?:  (id: number) => void;
}) {
  const color = TEAM_COLORS[player.team];
  const highlighted = isHolder || isPassFrom || isPassTo;
  const isLeft = side === "left";

  return (
    <div
      onClick={() => onSelect?.(player.id)}
      className={`flex items-center gap-2 px-3 py-2 border-b border-border/30 transition-colors ${
        onSelect ? "cursor-pointer" : ""
      } ${isLeft ? "" : "flex-row-reverse"} ${
        isSelected ? "bg-primary/10 border-l-2 border-primary" : highlighted ? "bg-secondary/40" : "hover:bg-secondary/30"
      }`}
      style={{ borderLeft: isSelected ? undefined : (isHolder && isLeft ? `2px solid ${color}` : undefined), borderRight: isHolder && !isLeft ? `2px solid ${color}` : undefined }}
    >
      <div className={`w-2 h-2 rounded-full shrink-0`} style={{ background: color }} />
      <span className="w-8 text-xs font-bold text-muted-foreground uppercase">{player.role}</span>
      <span className={`flex-1 text-sm font-medium text-foreground ${isLeft ? "" : "text-right"}`}>
        {player.name}
      </span>

      {rating !== undefined && (
        <span className={`text-sm font-bold tabular-nums ${ratingColor(rating)}`}>
          {rating.toFixed(1)}
        </span>
      )}

      {decision && DECISION_BADGE[decision.type] ? (
        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${DECISION_BADGE[decision.type]!.className}`}>
          {DECISION_BADGE[decision.type]!.label}
        </span>
      ) : (
        <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-secondary/50 text-muted-foreground border border-border/50">
          {isHolder ? "BALL" : isPassFrom ? "FROM" : isPassTo ? "TO" : "IDLE"}
        </span>
      )}
    </div>
  );
}

export function TeamPanel({
  team,
  players,
  score,
  ballHolderId,
  passFromId,
  passToId,
  decisions,
  ratings,
  selectedPlayerId,
  onSelectPlayer,
}: {
  team:             "A" | "B";
  players:          GamePlayer[];
  score:            number;
  ballHolderId:     number;
  passFromId?:      number;
  passToId?:        number;
  decisions?:       Record<number, PlayerDecision>;
  ratings?:         Record<number, number>;
  selectedPlayerId?: number | null;
  onSelectPlayer?:  (id: number) => void;
}) {
  const color = TEAM_COLORS[team];
  const side = team === "A" ? "left" : "right";
  const isLeft = side === "left";
  const dotColor = team === "A" ? "bg-blue-500" : "bg-red-500";
  const scoreColor = team === "A" ? "text-blue-400" : "text-red-400";

  return (
    <div className="w-56 card-arcade border-r border-border flex flex-col shrink-0">
      <div className={`flex items-center justify-between p-4 border-b border-border ${isLeft ? "" : "flex-row-reverse"}`}>
        <div className={`flex items-center gap-2 ${isLeft ? "" : "flex-row-reverse"}`}>
          <div className={`w-2.5 h-2.5 rounded-full ${dotColor}`} />
          <span className="font-bold text-foreground">Team {team}</span>
        </div>
        <span className={`text-2xl font-black font-display ${scoreColor}`}>{score}</span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {players.map((p) => (
          <PlayerRow
            key={p.id}
            player={p}
            isHolder={p.id === ballHolderId && passFromId === undefined}
            isPassFrom={p.id === passFromId}
            isPassTo={p.id === passToId}
            decision={decisions?.[p.id]}
            rating={ratings?.[p.id]}
            side={side}
            isSelected={selectedPlayerId === p.id}
            onSelect={onSelectPlayer}
          />
        ))}
      </div>
    </div>
  );
}
