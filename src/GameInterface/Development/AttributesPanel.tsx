import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { ratingTextClass10 } from "@/GameInterface/scoreColors";

export type AttrDirection = "up" | "stable" | "down";
export type AttrFocus = "primary" | "secondary" | "limited";

export interface DevAttribute {
  name: string;
  value: number;
  direction: AttrDirection;
  focus: AttrFocus;
  /** 0–1: how far the DP buffer is toward the next level-up (undefined = unknown) */
  progressPct?: number;
}

interface AttributesPanelProps {
  attributes: DevAttribute[];
}

const directionConfig = {
  up:     { icon: TrendingUp,   color: "text-green-400",       label: "Improving" },
  stable: { icon: Minus,         color: "text-muted-foreground", label: "Stable" },
  down:   { icon: TrendingDown,  color: "text-red-400",         label: "Declining" },
};

const focusConfig = {
  primary:   { color: "text-primary",          barColor: "bg-primary",          glowClass: "shadow-lg shadow-primary/30" },
  secondary: { color: "text-blue-400",         barColor: "bg-blue-500",         glowClass: "" },
  limited:   { color: "text-muted-foreground", barColor: "bg-muted-foreground", glowClass: "" },
};

export function AttributesPanel({ attributes }: AttributesPanelProps) {
  return (
    <div className="card-arcade rounded-xl p-5">
      <h3 className="text-lg font-bold font-display uppercase tracking-wider mb-4 m-0">
        Attributes
      </h3>

      <div className="space-y-4">
        {attributes.map((attr) => {
          const dir = directionConfig[attr.direction];
          const DirIcon = dir.icon;
          const focus = focusConfig[attr.focus];
          const pct = (attr.value / 10) * 100;

          return (
            <div key={attr.name}>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-3">
                  <span className={`font-semibold ${focus.color}`}>{attr.name}</span>
                  {attr.focus === "primary" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/20 text-primary font-bold uppercase">
                      Primary
                    </span>
                  )}
                  {attr.focus === "secondary" && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-bold uppercase">
                      Secondary
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <span className={`text-lg font-bold font-display ${ratingTextClass10(attr.value)}`}>{attr.value.toFixed(1)}</span>
                  <div className={`flex items-center gap-1 ${dir.color}`}>
                    <DirIcon className="w-4 h-4" />
                    <span className="text-xs font-medium">{dir.label}</span>
                  </div>
                </div>
              </div>

              <div className="h-3 bg-background/80 rounded-full overflow-hidden border border-border/30">
                <div
                  className={`h-full ${focus.barColor} rounded-full transition-all duration-500 ${focus.glowClass}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {attr.progressPct !== undefined && attr.value < 10 && (
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider shrink-0">
                    DP
                  </span>
                  <div className="flex-1 h-1.5 bg-background/80 rounded-full overflow-hidden border border-border/20">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        attr.direction === "up"
                          ? "bg-green-500 animate-pulse"
                          : attr.direction === "down"
                          ? "bg-red-500"
                          : "bg-muted-foreground/50"
                      }`}
                      style={{ width: `${Math.min(100, attr.progressPct * 100)}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground tabular-nums shrink-0 w-7 text-right">
                    {Math.round(attr.progressPct * 100)}%
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
