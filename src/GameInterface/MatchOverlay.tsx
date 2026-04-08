import { TEAM_COLORS } from "@/GameInterface/TeamPanel";

interface Props {
  kind: "halfTime" | "matchEnd" | null;
  score: { A: number; B: number };
  /** Club primary kit colours — falls back to engine blues/reds when omitted */
  primaryColorA?: string;
  primaryColorB?: string;
}

export function MatchOverlay({ kind, score, primaryColorA, primaryColorB }: Props) {
  if (!kind) return null;

  const a = primaryColorA ?? TEAM_COLORS.A;
  const b = primaryColorB ?? TEAM_COLORS.B;

  const title = kind === "halfTime" ? "Half Time" : "Full Time";
  const subtitle = kind === "halfTime" ? "Second half starting soon…" : "Match over";

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
      <div className="absolute inset-0 bg-background/55 backdrop-blur-[2px]" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: `
            radial-gradient(ellipse 80% 55% at 50% 42%, ${a}18 0%, transparent 55%),
            radial-gradient(ellipse 50% 45% at 22% 55%, ${a}14 0%, transparent 55%),
            radial-gradient(ellipse 50% 45% at 78% 55%, ${b}14 0%, transparent 55%)
          `,
        }}
      />

      <div
        className="relative rounded-3xl p-[1px]"
        style={{
          background: `linear-gradient(135deg, ${a}, ${b})`,
          boxShadow: `0 0 0 1px ${a}30, 0 28px 100px -24px ${a}55, 0 28px 100px -24px ${b}50`,
          animation: "goal-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both",
        }}
      >
        <div
          className="flex flex-col items-center gap-4 px-16 py-11 sm:px-20 sm:py-12 rounded-3xl border border-border/50 bg-card/92"
          style={{
            boxShadow: `inset 0 1px 0 ${a}25, inset 0 -1px 0 ${b}20`,
          }}
        >
          <div
            className="text-5xl font-black tracking-widest leading-none font-display bg-clip-text text-transparent"
            style={{
              backgroundImage: `linear-gradient(90deg, ${a}, ${b})`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
            }}
          >
            {title}
          </div>

          <div className="flex items-center gap-5 my-1">
            <span
              className="text-5xl font-black tabular-nums font-display"
              style={{
                color: a,
                textShadow: `0 0 32px ${a}70, 0 0 64px ${a}35`,
              }}
            >
              {score.A}
            </span>
            <span className="text-3xl font-bold text-muted-foreground/35">–</span>
            <span
              className="text-5xl font-black tabular-nums font-display"
              style={{
                color: b,
                textShadow: `0 0 32px ${b}70, 0 0 64px ${b}35`,
              }}
            >
              {score.B}
            </span>
          </div>

          <div className="text-sm font-semibold tracking-widest text-muted-foreground uppercase">{subtitle}</div>
        </div>
      </div>
    </div>
  );
}
