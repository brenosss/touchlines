import type { GamePlayer } from "@/GameEngine/types";
import type { PlayerDecision } from "@/GameEngine/Domain/DecisionTree";
import { ratingTextClass10 } from "@/GameInterface/scoreColors";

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
  step_into_carry_lane: { label: "STEP",    className: "text-red-400 border-red-400" },
  idle:                 { label: "IDLE",    className: "text-muted-foreground/20 border-muted-foreground/20" },
};

function energyBarColor(energy: number): string {
  if (energy >= 60) return "bg-emerald-500/90";
  if (energy >= 35) return "bg-amber-500/90";
  return "bg-red-500/85";
}

function EnergyReadout({ energy }: { energy: number }) {
  const v = Math.max(0, Math.min(100, energy));
  const barClass = energyBarColor(v);
  return (
    <div className="flex items-center gap-2 min-w-[5.5rem] shrink-0">
      <div className="h-1.5 flex-1 rounded-full bg-muted/80 overflow-hidden min-w-[2.5rem]">
        <div className={`h-full rounded-full transition-[width] ${barClass}`} style={{ width: `${v}%` }} />
      </div>
      <span className="text-[10px] font-bold tabular-nums text-muted-foreground w-6 text-right">{Math.round(v)}</span>
    </div>
  );
}

function actionLabel(
  decision: PlayerDecision | undefined,
  isHolder: boolean,
  isPassFrom: boolean,
  isPassTo: boolean,
): { label: string; className: string } {
  if (decision && DECISION_BADGE[decision.type]) {
    return {
      label: DECISION_BADGE[decision.type]!.label,
      className: DECISION_BADGE[decision.type]!.className,
    };
  }
  if (isHolder) return { label: "BALL", className: "text-amber-400 border-amber-400/70" };
  if (isPassFrom) return { label: "FROM", className: "text-blue-400 border-blue-400/70" };
  if (isPassTo) return { label: "TO", className: "text-blue-400 border-blue-400/70" };
  return { label: "IDLE", className: "text-muted-foreground/70 border-border/60" };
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
  const act = actionLabel(decision, isHolder, isPassFrom, isPassTo);

  return (
    <div
      onClick={() => onSelect?.(player.id)}
      className={`flex flex-col gap-1 px-3 py-2 border-b border-border/30 transition-colors ${
        onSelect ? "cursor-pointer" : ""
      } ${isSelected ? "bg-primary/10 border-l-2 border-primary" : highlighted ? "bg-secondary/40" : "hover:bg-secondary/30"} ${
        isLeft ? "" : "items-end"
      }`}
      style={{
        borderLeft: isSelected ? undefined : isHolder && isLeft ? `2px solid ${color}` : undefined,
        borderRight: isHolder && !isLeft ? `2px solid ${color}` : undefined,
      }}
    >
      <div className={`flex items-center gap-2 w-full ${isLeft ? "" : "flex-row-reverse"}`}>
        <div className={`w-2 h-2 rounded-full shrink-0`} style={{ background: color }} />
        <span className="w-8 text-xs font-bold text-muted-foreground uppercase shrink-0">{player.role}</span>
        <span className={`flex-1 min-w-0 text-sm font-medium text-foreground truncate ${isLeft ? "" : "text-right"}`}>
          {player.name}
        </span>
        {rating !== undefined && (
          <span className={`text-sm font-bold tabular-nums shrink-0 ${ratingTextClass10(rating)}`}>{rating.toFixed(1)}</span>
        )}
      </div>

      <div className={`flex items-center w-full gap-2 ${isLeft ? "justify-between flex-row" : "justify-between flex-row-reverse"}`}>
        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border shrink-0 ${act.className}`}>
          {act.label}
        </span>
        <EnergyReadout energy={player.energy} />
      </div>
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
    <div className="w-64 card-arcade border-r border-border flex flex-col shrink-0">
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
