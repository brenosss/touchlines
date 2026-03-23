import { TrendingUp, TrendingDown, Minus, Activity } from "lucide-react";

export type TrendDirection = "up" | "stable" | "down";

interface RecentTrendProps {
  trend: readonly TrendDirection[];
}

const directionConfig = {
  up:     { icon: TrendingUp,   color: "text-green-400",       bgColor: "bg-green-500/20" },
  stable: { icon: Minus,         color: "text-muted-foreground", bgColor: "bg-muted/50" },
  down:   { icon: TrendingDown,  color: "text-red-400",         bgColor: "bg-red-500/20" },
};

export function RecentTrend({ trend }: RecentTrendProps) {
  const upCount = trend.filter((t) => t === "up").length;
  const downCount = trend.filter((t) => t === "down").length;

  let overall: TrendDirection = "stable";
  if (upCount > downCount + 1) overall = "up";
  else if (downCount > upCount + 1) overall = "down";

  const overallCfg = directionConfig[overall];
  const OverallIcon = overallCfg.icon;

  return (
    <div className="card-arcade rounded-xl p-5">
      <div className="flex items-center gap-2 mb-4">
        <Activity className="w-5 h-5 text-primary" />
        <h3 className="text-lg font-bold font-display uppercase tracking-wider m-0">
          Recent Form
        </h3>
      </div>

      <div className="flex items-center justify-center gap-2 mb-4">
        {trend.map((dir, idx) => {
          const cfg = directionConfig[dir];
          const Icon = cfg.icon;
          return (
            <div
              key={idx}
              className={`w-10 h-10 rounded-lg ${cfg.bgColor} flex items-center justify-center transition-transform hover:scale-110`}
            >
              <Icon className={`w-5 h-5 ${cfg.color}`} />
            </div>
          );
        })}
      </div>

      <div className={`flex items-center justify-center gap-2 p-3 rounded-lg ${overallCfg.bgColor}`}>
        <OverallIcon className={`w-5 h-5 ${overallCfg.color}`} />
        <span className={`font-semibold ${overallCfg.color}`}>
          {overall === "up" && "Trending Upward"}
          {overall === "stable" && "Holding Steady"}
          {overall === "down" && "Trending Downward"}
        </span>
      </div>
    </div>
  );
}
