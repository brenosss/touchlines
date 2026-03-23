import { useState, useMemo } from "react";
import { ChevronUp, ChevronDown, Star } from "lucide-react";
import type { Squad } from "@/types/playerTypes";
import { comparePositions } from "@/types/positionOrder";
import { toDisplayPlayer } from "@/GameInterface/playerHelpers";
import type { DisplayPlayer, StatusLevel } from "@/GameInterface/playerHelpers";
import { getPositionColor, getMainRole, MAIN_ROLE_ABBR } from "@/GameInterface/positionHelpers";

const columns = [
  { key: "pos", label: "Pos", width: "w-24 min-w-[4.5rem]" },
  { key: "name", label: "Name", width: "flex-1 min-w-[140px]" },
  { key: "age", label: "Age", width: "w-12" },
  { key: "avg", label: "Avg", width: "w-14" },
  { key: "energy", label: "Energy", width: "w-24" },
  { key: "phase", label: "Phase", width: "w-20" },
  { key: "training", label: "Train", width: "w-20" },
  { key: "moral", label: "Moral", width: "w-20" },
  { key: "salary", label: "Salary", width: "w-20" },
  { key: "value", label: "Value", width: "w-16" },
  { key: "goals", label: "G", width: "w-10" },
  { key: "avgRating", label: "Rating", width: "w-20" },
];

export function SquadTable({
  squad,
  selectedId,
  onSelectPlayer,
}: {
  squad: Squad | null;
  selectedId: string;
  onSelectPlayer: (player: DisplayPlayer | null) => void;
}) {
  const [sortKey, setSortKey] = useState<string>("pos");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const players = useMemo<DisplayPlayer[]>(() => {
    if (!squad) return [];
    return squad.players.map((p) => toDisplayPlayer(p, squad.name));
  }, [squad]);

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const sortedPlayers = useMemo(() => {
    return [...players].sort((a, b) => {
      const aVal = a[sortKey as keyof DisplayPlayer];
      const bVal = b[sortKey as keyof DisplayPlayer];
      if (sortKey === "pos" && typeof aVal === "string" && typeof bVal === "string") {
        const cmp = comparePositions(aVal, bVal);
        if (cmp !== 0) return sortDir === "asc" ? cmp : -cmp;
        return a.name.localeCompare(b.name);
      }
      if (typeof aVal === "string" && typeof bVal === "string") {
        return sortDir === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
      }
      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortDir === "asc" ? aVal - bVal : bVal - aVal;
      }
      return 0;
    });
  }, [players, sortKey, sortDir]);

  if (!squad || players.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-12">
        <p className="text-muted-foreground text-sm m-0">No squad data available.</p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden">
      <div className="flex items-center bg-muted/30 border-b border-border text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
        {columns.map((col) => (
          <button
            key={col.key}
            onClick={() => handleSort(col.key)}
            className={`px-3 py-3 text-left hover:text-primary transition-colors flex items-center gap-1 cursor-pointer bg-transparent border-0 ${col.width}`}
          >
            {col.label}
            {sortKey === col.key &&
              (sortDir === "asc" ? (
                <ChevronUp className="w-3 h-3 text-primary" />
              ) : (
                <ChevronDown className="w-3 h-3 text-primary" />
              ))}
          </button>
        ))}
        <div className="w-10 px-3 py-3" />
      </div>

      <div className="overflow-y-auto max-h-[calc(100vh-280px)]">
        {sortedPlayers.map((player, index) => (
          <div
            key={player.id}
            onClick={() => onSelectPlayer(selectedId === player.id ? null : player)}
            className={`flex items-center text-xs border-b border-border/30 cursor-pointer transition-all ${
              selectedId === player.id
                ? "bg-primary/15 border-l-2 border-l-primary"
                : index % 2 === 0
                  ? "bg-transparent hover:bg-muted/20"
                  : "bg-muted/5 hover:bg-muted/20"
            }`}
          >
            <div className={`px-3 py-2.5 font-black text-[11px] ${getPositionColor(player.pos)} w-24 min-w-[4.5rem]`} title={player.positions.join(", ")}>
              {MAIN_ROLE_ABBR[getMainRole(player.pos)]}
            </div>
            <div className="px-3 py-2.5 flex-1 min-w-[140px] font-semibold text-foreground truncate">
              {player.name}
            </div>
            <div className="px-3 py-2.5 w-12 text-muted-foreground font-medium">{player.age}</div>
            <div className="px-3 py-2.5 w-14">
              <AvgBadge value={player.avg} />
            </div>
            <div className="px-3 py-2.5 w-24">
              <EnergyBar value={player.energy} />
            </div>
            <div className="px-3 py-2.5 w-20">
              <StatusBadge level={player.phase} />
            </div>
            <div className="px-3 py-2.5 w-20">
              <StatusBadge level={player.training} />
            </div>
            <div className="px-3 py-2.5 w-20">
              <StatusBadge level={player.moral} />
            </div>
            <div className="px-3 py-2.5 w-20 text-muted-foreground font-medium">
              {player.salary}
            </div>
            <div className="px-3 py-2.5 w-16 text-primary font-bold">{player.value}</div>
            <div className="px-3 py-2.5 w-10 text-foreground font-bold">{player.goals}</div>
            <div className="px-3 py-2.5 w-20">
              <RatingBadge value={player.avgRating} />
            </div>
            <div className="w-10 px-3 py-2.5">
              <FitStatusIcon status={player.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AvgBadge({ value }: { value: number }) {
  const getColor = () => {
    if (value >= 8) return "bg-primary/20 text-primary border-primary/50";
    if (value >= 7) return "bg-blue-500/20 text-blue-400 border-blue-500/50";
    if (value >= 6) return "bg-muted text-foreground border-border";
    if (value >= 5) return "bg-chart-4/20 text-chart-4 border-chart-4/50";
    return "bg-destructive/20 text-destructive border-destructive/50";
  };
  return (
    <span className={`inline-flex items-center justify-center px-2 py-1 rounded-md text-[11px] font-black border ${getColor()}`}>
      {value.toFixed(1)}
    </span>
  );
}

function RatingBadge({ value }: { value: number }) {
  if (value === 0) {
    return <span className="text-[11px] text-muted-foreground/40 font-medium">—</span>;
  }
  const color =
    value >= 8 ? "text-primary" :
    value >= 7 ? "text-blue-400" :
    value >= 6 ? "text-foreground" :
    value >= 5 ? "text-chart-4" :
    "text-destructive";
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-black ${color}`}>
      <Star className="w-3 h-3 fill-current" />
      {value.toFixed(1)}
    </span>
  );
}

function EnergyBar({ value }: { value: number }) {
  const getBarColor = () => {
    if (value >= 80) return "bg-gradient-to-r from-primary/80 to-primary";
    if (value >= 50) return "bg-gradient-to-r from-chart-4/80 to-chart-4";
    return "bg-gradient-to-r from-destructive/80 to-destructive";
  };
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 bg-muted/30 rounded-full overflow-hidden">
        <div className={`h-full rounded-full transition-all ${getBarColor()}`} style={{ width: `${value}%` }} />
      </div>
      <span className="text-[10px] text-muted-foreground font-bold w-8">{value}%</span>
    </div>
  );
}

const statusLabels: Record<StatusLevel, string> = { 1: "Bad", 2: "Poor", 3: "OK", 4: "Good", 5: "Top" };
const statusColors: Record<StatusLevel, string> = {
  1: "bg-destructive/20 text-destructive border-destructive/40",
  2: "bg-orange-500/20 text-orange-400 border-orange-500/40",
  3: "bg-chart-4/20 text-chart-4 border-chart-4/40",
  4: "bg-blue-500/20 text-blue-400 border-blue-500/40",
  5: "bg-primary/20 text-primary border-primary/40",
};

function StatusBadge({ level }: { level: StatusLevel }) {
  return (
    <span className={`inline-flex items-center justify-center w-full px-1 py-0.5 rounded text-[9px] font-bold border uppercase tracking-wide ${statusColors[level]}`}>
      {statusLabels[level]}
    </span>
  );
}

function FitStatusIcon({ status }: { status: string }) {
  if (status === "fit") return <div className="w-3 h-3 rounded-full bg-primary glow-primary-sm" title="Fit" />;
  if (status === "injured") return <div className="w-3 h-3 rounded-full bg-destructive" title="Injured" style={{ boxShadow: "0 0 8px rgb(239 68 68 / 0.5)" }} />;
  if (status === "suspended") return <div className="w-3 h-3 rounded-full bg-chart-4" title="Suspended" style={{ boxShadow: "0 0 8px rgb(250 204 21 / 0.5)" }} />;
  return null;
}

