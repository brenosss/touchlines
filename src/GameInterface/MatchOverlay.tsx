import { TEAM_COLORS } from "@/GameInterface/TeamPanel";

interface Props {
  kind:  'halfTime' | 'matchEnd' | null;
  score: { A: number; B: number };
}

export function MatchOverlay({ kind, score }: Props) {
  if (!kind) return null;

  const title    = kind === 'halfTime' ? 'Half Time' : 'Full Time';
  const subtitle = kind === 'halfTime' ? 'Second half starting soon…' : 'Match over';

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 pointer-events-none">
      <div className="absolute inset-0 bg-background/40 backdrop-blur-sm" />

      <div
        className="relative flex flex-col items-center gap-4 px-20 py-12 rounded-3xl border border-border card-arcade"
        style={{
          animation: 'goal-pop 0.35s cubic-bezier(0.34, 1.56, 0.64, 1) both',
        }}
      >
        <div className="text-5xl font-black tracking-widest text-foreground leading-none font-display">
          {title}
        </div>

        <div className="flex items-center gap-5 my-1">
          <span className="text-5xl font-black tabular-nums" style={{ color: TEAM_COLORS.A }}>
            {score.A}
          </span>
          <span className="text-3xl font-bold text-muted-foreground/40">–</span>
          <span className="text-5xl font-black tabular-nums" style={{ color: TEAM_COLORS.B }}>
            {score.B}
          </span>
        </div>

        <div className="text-sm font-semibold tracking-widest text-muted-foreground uppercase">
          {subtitle}
        </div>
      </div>
    </div>
  );
}
