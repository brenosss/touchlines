import { User, TrendingUp, TrendingDown, Minus } from "lucide-react";

export type AgePhase = "Developing" | "Approaching Peak" | "At Peak" | "Declining";
export type DevStatus = "improving" | "stable" | "declining";

interface PlayerProfileProps {
  player: {
    name: string;
    age: number;
    role: string;
    agePhase: AgePhase;
    developmentStatus: DevStatus;
  };
}

const agePhaseConfig: Record<AgePhase, { label: string; color: string; bgColor: string; borderColor: string }> = {
  Developing:        { label: "Developing",       color: "text-blue-400",    bgColor: "bg-blue-500/20",   borderColor: "border-blue-500/30" },
  "Approaching Peak": { label: "Approaching Peak", color: "text-yellow-400",  bgColor: "bg-yellow-500/20", borderColor: "border-yellow-500/30" },
  "At Peak":          { label: "At Peak",           color: "text-primary",     bgColor: "bg-primary/20",    borderColor: "border-primary/30" },
  Declining:          { label: "Declining",         color: "text-red-400",     bgColor: "bg-red-500/20",    borderColor: "border-red-500/30" },
};

const statusConfig: Record<DevStatus, { label: string; icon: typeof TrendingUp; color: string; bgColor: string }> = {
  improving: { label: "Improving", icon: TrendingUp,  color: "text-green-400",       bgColor: "bg-green-500/20" },
  stable:    { label: "Stable",    icon: Minus,        color: "text-muted-foreground", bgColor: "bg-muted/50" },
  declining: { label: "Declining", icon: TrendingDown, color: "text-red-400",         bgColor: "bg-red-500/20" },
};

export function PlayerProfile({ player }: PlayerProfileProps) {
  const phase = agePhaseConfig[player.agePhase];
  const status = statusConfig[player.developmentStatus];
  const StatusIcon = status.icon;

  return (
    <div className="card-arcade rounded-xl p-5">
      <div className="flex items-center gap-4 mb-5">
        <div className="w-16 h-16 rounded-xl bg-gradient-to-br from-primary/30 to-primary/10 border border-primary/30 flex items-center justify-center">
          <User className="w-8 h-8 text-primary" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-display tracking-wide m-0">{player.name}</h2>
          <p className="text-muted-foreground m-0">{player.role}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-background/50 rounded-lg p-3 border border-border/30">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 m-0">Age</p>
          <p className="text-2xl font-bold font-display m-0">{player.age}</p>
        </div>
        <div className={`rounded-lg p-3 border ${phase.bgColor} ${phase.borderColor}`}>
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 m-0">Phase</p>
          <p className={`text-sm font-bold m-0 ${phase.color}`}>{phase.label}</p>
        </div>
      </div>

      <div className={`mt-4 rounded-lg p-4 ${status.bgColor} border border-border/30`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1 m-0">Development Status</p>
            <p className={`text-lg font-bold m-0 ${status.color}`}>{status.label}</p>
          </div>
          <div className={`w-12 h-12 rounded-full ${status.bgColor} flex items-center justify-center`}>
            <StatusIcon className={`w-6 h-6 ${status.color}`} />
          </div>
        </div>
      </div>
    </div>
  );
}
