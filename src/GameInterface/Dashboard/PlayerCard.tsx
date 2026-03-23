import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { PlayerStatsRecord } from "@/types/playerTypes";
import { ATTRIBUTE_LABELS } from "@/GameInterface/AttributeLabels";
import type { AttributeId } from "@/GameInterface/AttributeLabels";
import { getMainRole, MAIN_ROLE_ABBR } from "@/GameInterface/positionHelpers";

const STAT_ABBR: Record<keyof PlayerStatsRecord, string> = {
  finishing:    "FIN",
  shotPower:    "PWR",
  dribbling:    "DRB",
  speed:        "SPD",
  acceleration: "ACC",
  passing:      "PAS",
  vision:       "VIS",
  firstTouch:   "FTC",
  pressing:     "PRS",
  tackling:     "TAC",
};

const STAT_GROUPS: { label: string; keys: (keyof PlayerStatsRecord)[] }[] = [
  { label: "Attack",  keys: ["finishing", "shotPower", "dribbling"] },
  { label: "Speed",   keys: ["speed", "acceleration"] },
  { label: "Passing", keys: ["passing", "vision", "firstTouch"] },
  { label: "Defense", keys: ["pressing", "tackling"] },
];

function StatBar({ statKey, value }: { statKey: keyof PlayerStatsRecord; value: number }) {
  const pct = (value / 10) * 100;
  const color =
    value >= 8 ? "bg-primary" :
    value >= 6 ? "bg-blue-400" :
    value >= 4 ? "bg-chart-4" : "bg-destructive";
  const attr = ATTRIBUTE_LABELS[statKey as AttributeId];
  return (
    <div className="relative flex items-center gap-2 group/stat">
      <span className="text-[9px] font-black text-muted-foreground uppercase tracking-wider w-7 shrink-0 cursor-default">
        {STAT_ABBR[statKey]}
      </span>
      <div className="flex-1 h-1.5 bg-muted/30 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-[10px] font-black text-foreground w-4 text-right">{value}</span>

      {/* Popover */}
      <div className="pointer-events-none absolute bottom-full left-0 mb-1.5 z-50 hidden group-hover/stat:block">
        <div className="bg-popover border border-border rounded-lg px-3 py-2 shadow-lg w-44">
          <p className="text-[11px] font-black text-foreground mb-0.5">{attr.label}</p>
          <p className="text-[10px] text-muted-foreground leading-relaxed">{attr.description}</p>
        </div>
      </div>
    </div>
  );
}

function AvgRing({ value }: { value: number }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const fill = (value / 10) * circ;
  const color =
    value >= 8 ? "#a3e635" :
    value >= 7 ? "#60a5fa" :
    value >= 6 ? "#e5e7eb" : "#f87171";
  return (
    <svg width={56} height={56} className="shrink-0">
      <circle cx={28} cy={28} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={4} />
      <circle
        cx={28} cy={28} r={r} fill="none"
        stroke={color} strokeWidth={4}
        strokeDasharray={`${fill} ${circ - fill}`}
        strokeLinecap="round"
        transform="rotate(-90 28 28)"
      />
      <text x={28} y={33} textAnchor="middle" fontSize={13} fontWeight="900" fill={color} fontFamily="monospace">
        {value.toFixed(1)}
      </text>
    </svg>
  );
}

const mainRoleColors: Record<string, string> = {
  GK:         "bg-chart-4/20 text-chart-4 border-chart-4/40",
  Defender:   "bg-blue-500/20 text-blue-400 border-blue-500/40",
  Midfielder: "bg-primary/20 text-primary border-primary/40",
  Forward:    "bg-destructive/20 text-destructive border-destructive/40",
};

export function PlayerCard({ player }: { player: DisplayPlayer }) {
  const mainRole = getMainRole(player.pos);
  const posColor = mainRoleColors[mainRole] ?? "bg-muted/20 text-muted-foreground border-border";

  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      {/* Header */}
      <div
        className="relative p-4 flex items-center gap-3"
        style={{
          background: `linear-gradient(135deg, ${player.stats.speed >= 7 ? "rgba(163,230,53,0.12)" : "rgba(96,165,250,0.12)"} 0%, rgba(255,255,255,0.03) 100%)`,
        }}
      >
        {/* Avatar */}
        <div className="w-12 h-12 rounded-full border-2 border-primary/40 bg-muted/30 flex items-center justify-center shrink-0">
          <span className="text-lg font-black text-primary font-display">
            {player.name.charAt(0)}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-foreground truncate leading-tight">{player.name}</p>
          <p className="text-[10px] text-muted-foreground truncate">{player.club}</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className={`text-[9px] font-black px-1.5 py-0.5 rounded border uppercase tracking-wider ${posColor}`}>
              {MAIN_ROLE_ABBR[mainRole]}
            </span>
            <span className="text-[9px] text-muted-foreground">
              {player.preferredFoot === "right" ? "R" : "L"} · {player.age}y
            </span>
          </div>
        </div>

        <AvgRing value={player.avg} />

      </div>

      {/* Archetype + summary */}
      <div className="px-4 py-3 border-t border-border/50">
        <p className="text-[10px] font-black text-primary uppercase tracking-wider mb-1">{player.archetype}</p>
        <p className="text-[10px] text-muted-foreground leading-relaxed">{player.summary}</p>
      </div>

      {/* Stats */}
      <div className="px-4 pb-3 space-y-3 border-t border-border/50 pt-3">
        {STAT_GROUPS.map(group => (
          <div key={group.label}>
            <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-1.5">
              {group.label}
            </p>
            <div className="space-y-1">
              {group.keys.map(key => (
                <StatBar
                  key={key}
                  statKey={key}
                  value={player.stats[key]}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Traits */}
      <div className="px-4 pb-3 border-t border-border/50 pt-3">
        <p className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2">Traits</p>
        <div className="flex flex-wrap gap-1">
          {player.traits.map(trait => (
            <span key={trait} className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-muted/30 text-muted-foreground border border-border">
              {trait}
            </span>
          ))}
        </div>
      </div>

      {/* Footer: value / salary / energy */}
      <div className="px-4 pb-4 border-t border-border/50 pt-3 grid grid-cols-3 gap-2">
        <div className="text-center">
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5">Value</p>
          <p className="text-xs font-black text-primary font-display">{player.value}</p>
        </div>
        <div className="text-center">
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5">Salary</p>
          <p className="text-xs font-black text-foreground font-display">{player.salary}k</p>
        </div>
        <div className="text-center">
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider mb-0.5">Energy</p>
          <p className="text-xs font-black text-foreground font-display">{player.energy}%</p>
        </div>
      </div>
    </div>
  );
}
