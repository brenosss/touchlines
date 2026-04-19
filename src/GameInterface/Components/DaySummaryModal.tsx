import { useMemo } from "react";
import { Trophy, Dumbbell, Moon, X, TrendingUp, TrendingDown, Minus } from "lucide-react";
import type {
  DayLog,
  DayEvent,
  MatchEvent,
  TrainingEvent,
  RestEvent,
  PlayerDevelopmentChange,
  TrainingEffect,
  RestEffect,
} from "@/types/dayLogTypes";
import type { LeagueData, RosterPlayer } from "@/types/playerTypes";
import { Modal } from "@/GameInterface/Components/Modal";
import { ClubLogo, squadLogoUrl } from "@/GameInterface/Components/ClubLogo";
import { teamDisplayNameFromLeagues } from "@/GameInterface/teamDisplayName";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { getMainRole } from "@/GameInterface/positionHelpers";

interface Props {
  dayLog:    DayLog;
  onDismiss: () => void;
  mySquadId: string;
  leagues:   LeagueData[];
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function weekdayUpper(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  return d.toLocaleDateString("en-GB", { weekday: "long" }).toUpperCase();
}

function seasonLabel(year: number | undefined): string {
  if (year == null || !Number.isFinite(year)) return "SEASON —";
  const yy = String(year).slice(-2).padStart(2, "0");
  return `SEASON ${yy}`;
}

/** Single badge for the active day type only (no inactive option shown). */
function DayModeBadge({ mode }: { mode: "training" | "rest" }) {
  const isRest = mode === "rest";
  return (
    <div className="flex justify-center">
      <div
        className="inline-flex items-center justify-center gap-2 rounded-full border border-primary/35 bg-primary/15 px-6 py-2.5 text-[10px] font-black uppercase tracking-widest text-primary shadow-[0_0_12px_oklch(0.75_0.18_var(--team-hue)/0.2)]"
        role="status"
      >
        {isRest ? (
          <>
            <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden />
            Rest day
          </>
        ) : (
          <>
            <Dumbbell className="w-3.5 h-3.5 shrink-0" aria-hidden />
            Training day
          </>
        )}
      </div>
    </div>
  );
}

function primaryRoleLabel(positions: string[]): string {
  const p = positions[0] ?? "CM";
  if (positions.includes("GK") || p === "GK") return "Goalkeeper";
  if (p === "ST" || p === "CF") return "Striker";
  const main = getMainRole(p);
  switch (main) {
    case "Defender":   return "Defender";
    case "Midfielder": return "Midfielder";
    case "Forward":    return "Forward";
    default:           return "Goalkeeper";
  }
}

function playerInitials(name: string): string {
  const parts = name.trim().split(/\s+/u).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function trainingFitnessLabel(delta: number): { text: string; tone: "neg" | "neu" } {
  const a = Math.abs(delta);
  if (a < 0.05) return { text: "No change", tone: "neu" };
  if (a < 4)    return { text: "Light fatigue", tone: "neg" };
  if (a < 8)    return { text: "Fatigued", tone: "neg" };
  return { text: "Drained", tone: "neg" };
}

function trainingPointsLabel(points: number): { text: string; tone: "pos" | "neu" } {
  if (points < 0.05) return { text: "Flat", tone: "neu" };
  if (points < 1)    return { text: "Small improvement", tone: "pos" };
  if (points < 1.75) return { text: "Good progress", tone: "pos" };
  if (points < 2.5)  return { text: "Great progress", tone: "pos" };
  return { text: "Huge improvement", tone: "pos" };
}

function restFitnessLabel(delta: number): { text: string; tone: "pos" | "neu" } {
  if (delta < 0.05) return { text: "No change", tone: "neu" };
  if (delta < 6)    return { text: "Refreshed", tone: "pos" };
  if (delta < 11)   return { text: "Recovery", tone: "pos" };
  return { text: "Strong recovery", tone: "pos" };
}

function restReadinessLabel(pointsDelta: number): { text: string; tone: "neg" | "neu" } {
  const a = Math.abs(pointsDelta);
  if (a < 0.05) return { text: "Sharpness held", tone: "neu" };
  if (a < 1)    return { text: "Minor rust", tone: "neg" };
  return { text: "Sharpness faded", tone: "neg" };
}

type OutcomeTone = "pos" | "neg" | "neu";

function toneClass(tone: OutcomeTone): string {
  switch (tone) {
    case "pos": return "text-emerald-400";
    case "neg": return "text-red-400";
    default:    return "text-muted-foreground";
  }
}

function OutcomePhrase({ text, tone, className = "" }: { text: string; tone: OutcomeTone; className?: string }) {
  const Icon = tone === "pos" ? TrendingUp : tone === "neg" ? TrendingDown : Minus;
  return (
    <span className={`inline-flex items-center justify-end gap-1 font-bold text-[10px] leading-tight text-right ${toneClass(tone)} ${className}`}>
      <Icon className="w-3 h-3 shrink-0 opacity-90" />
      <span className="break-words">{text}</span>
    </span>
  );
}

function SquadTrainingRestCard({
  mode, teamName, effects, playerById,
}: {
  mode: "training" | "rest";
  teamName: string;
  effects: TrainingEffect[] | RestEffect[];
  playerById: Map<string, RosterPlayer>;
}) {
  const squadTitle = teamName.trim().toUpperCase() || "YOUR SQUAD";
  return (
    <div className="rounded-2xl overflow-hidden border border-border/80 bg-gradient-to-b from-secondary/25 to-background/80 shadow-[inset_0_1px_0_oklch(1_0_0/0.06)]">
      <div className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(4.75rem,1fr)_minmax(4.75rem,1fr)] gap-x-2 items-center px-3 sm:px-4 py-3 border-b border-border/60 bg-black/20">
        <div aria-hidden />
        <span className="text-[10px] font-black tracking-[0.2em] text-foreground min-w-0 truncate">{squadTitle}</span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/70 text-right">Fitness</span>
        <span className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground/70 text-right">Training</span>
      </div>
      <div className="divide-y divide-border/40">
        {effects.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-muted-foreground">No players in this session.</div>
        ) : (
          effects.map((e, i) => {
            const p = playerById.get(String(e.playerId));
            const role = p ? primaryRoleLabel(p.positions) : "—";
            const initials = playerInitials(e.name);
            let fit: { text: string; tone: OutcomeTone };
            let second: { text: string; tone: OutcomeTone };
            if (mode === "training") {
              const te = e as TrainingEffect;
              const f = trainingFitnessLabel(te.fitnessDelta);
              const t = trainingPointsLabel(te.trainingPoints);
              fit    = { text: f.text, tone: f.tone === "neu" ? "neu" : "neg" };
              second = { text: t.text, tone: t.tone === "neu" ? "neu" : "pos" };
            } else {
              const re = e as RestEffect;
              const f = restFitnessLabel(re.fitnessDelta);
              const r = restReadinessLabel(re.pointsDelta);
              fit    = { text: f.text, tone: f.tone === "neu" ? "neu" : "pos" };
              second = { text: r.text, tone: r.tone === "neu" ? "neu" : "neg" };
            }
            return (
              <div key={`${e.playerId}-${i}`} className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(4.75rem,1fr)_minmax(4.75rem,1fr)] gap-x-2 items-center px-3 sm:px-4 py-3">
                <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-[11px] font-black text-primary-foreground bg-gradient-to-br from-primary/80 to-primary/40 border border-primary/50 shadow-sm" aria-hidden>
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-foreground truncate">{e.name}</div>
                  <div className="text-[11px] text-muted-foreground">{role}</div>
                </div>
                <OutcomePhrase text={fit.text} tone={fit.tone} className="min-w-0" />
                <OutcomePhrase text={second.text} tone={second.tone} className="min-w-0" />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

function lookupTeam(squadId: string, leagues: LeagueData[]) {
  for (const league of leagues) {
    const row = league.standings.find((s) => s.squadId === squadId);
    if (row) return { row, leagueSlug: league.slug };
  }
  return null;
}

function MatchCard({ event, leagues }: { event: MatchEvent; leagues: LeagueData[] }) {
  const homeName = teamDisplayNameFromLeagues(event.home, leagues);
  const awayName = teamDisplayNameFromLeagues(event.away, leagues);
  const homeTeam = lookupTeam(event.home, leagues);
  const awayTeam = lookupTeam(event.away, leagues);
  const homeLogoUrl = squadLogoUrl(event.home, homeTeam?.leagueSlug ?? event.competition, homeTeam?.row.slug);
  const awayLogoUrl = squadLogoUrl(event.away, awayTeam?.leagueSlug ?? event.competition, awayTeam?.row.slug);
  const homeColors = homeTeam?.row.colors ?? ["#555", "#888"];
  const awayColors = awayTeam?.row.colors ?? ["#555", "#888"];

  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-secondary/20">
        <Trophy className="w-3.5 h-3.5 text-primary" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          {event.competition.replace(/_/g, " ")} &middot; Round {event.round}
        </span>
      </div>

      <div className="px-4 py-4">
        <div className="flex items-center justify-center gap-6">
          <div className="flex-1 flex items-center justify-end gap-2 min-w-0">
            <span className="text-sm font-semibold text-foreground truncate">{homeName}</span>
            <ClubLogo
              logoUrl={homeLogoUrl}
              primaryColor={homeColors[0]}
              secondaryColor={homeColors[1]}
              className="w-8 h-8 rounded shrink-0"
            />
          </div>
          <div className="flex items-center gap-3">
            <span className="text-3xl font-black text-foreground tabular-nums font-display">
              {event.score.home}
            </span>
            <span className="text-xl text-muted-foreground/40">–</span>
            <span className="text-3xl font-black text-foreground tabular-nums font-display">
              {event.score.away}
            </span>
          </div>
          <div className="flex-1 flex items-center justify-start gap-2 min-w-0">
            <ClubLogo
              logoUrl={awayLogoUrl}
              primaryColor={awayColors[0]}
              secondaryColor={awayColors[1]}
              className="w-8 h-8 rounded shrink-0"
            />
            <span className="text-sm font-semibold text-foreground truncate">{awayName}</span>
          </div>
        </div>

        {event.scorers.length > 0 && (
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1">
            {event.scorers.map((s, i) => (
              <span key={i} className="text-[11px] text-muted-foreground">
                {s.playerName} {s.goals > 1 ? `(${s.goals})` : ""}
                <span className="text-muted-foreground/40 ml-1">
                  {s.team === "home" ? homeName : awayName}
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2 text-[10px] text-center">
          <StatCell label="Shots" home={event.teamStats.home.shots} away={event.teamStats.away.shots} />
          <StatCell label="Passes" home={event.teamStats.home.passesCompleted} away={event.teamStats.away.passesCompleted} />
          <StatCell label="Tackles" home={event.teamStats.home.tackles} away={event.teamStats.away.tackles} />
        </div>
      </div>
    </div>
  );
}

function StatCell({ label, home, away }: { label: string; home: number; away: number }) {
  return (
    <div className="bg-muted/20 rounded-lg px-2 py-1.5">
      <div className="text-muted-foreground/50 font-medium uppercase tracking-wider mb-1">{label}</div>
      <div className="flex justify-center gap-2">
        <span className="font-bold text-foreground tabular-nums">{home}</span>
        <span className="text-muted-foreground/30">-</span>
        <span className="font-bold text-foreground tabular-nums">{away}</span>
      </div>
    </div>
  );
}

function formatStatName(stat: string): string {
  return stat
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase());
}

function DevChangesCard({ changes }: { changes: PlayerDevelopmentChange[] }) {
  const ups   = changes.flatMap((c) => c.changes.filter((ch) => ch.delta === 1).map((ch) => ({ name: c.playerName, ...ch })));
  const downs = changes.flatMap((c) => c.changes.filter((ch) => ch.delta === -1).map((ch) => ({ name: c.playerName, ...ch })));

  if (ups.length === 0 && downs.length === 0) return null;

  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-secondary/20">
        <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Player Development
        </span>
      </div>
      <div className="px-4 py-3 space-y-1">
        {ups.map((ch, i) => (
          <div key={`up-${i}`} className="flex items-center justify-between text-[11px]">
            <span className="text-foreground/80">{ch.name}</span>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground/60">{formatStatName(ch.stat)}</span>
              <span className="flex items-center gap-0.5 text-emerald-400 font-bold">
                <TrendingUp className="w-3 h-3" />
                {ch.newValue}
              </span>
            </div>
          </div>
        ))}
        {downs.map((ch, i) => (
          <div key={`dn-${i}`} className="flex items-center justify-between text-[11px]">
            <span className="text-foreground/80">{ch.name}</span>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground/60">{formatStatName(ch.stat)}</span>
              <span className="flex items-center gap-0.5 text-red-400 font-bold">
                <TrendingDown className="w-3 h-3" />
                {ch.newValue}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EventCard({ event, leagues }: { event: DayEvent; leagues: LeagueData[] }) {
  switch (event.kind) {
    case "match":
      return <MatchCard event={event} leagues={leagues} />;
    default:
      return null;
  }
}

export function DaySummaryModal({ dayLog, onDismiss, mySquadId, leagues }: Props) {
  const { squad, save } = useGameSave();
  const playerById = useMemo(() => {
    const m = new Map<string, RosterPlayer>();
    if (squad?.players) {
      for (const p of squad.players) m.set(String(p.id), p);
    }
    return m;
  }, [squad]);

  const matchEvents = dayLog.events.filter((e): e is MatchEvent => e.kind === "match");
  const myMatch = matchEvents.find((e) => e.home === mySquadId || e.away === mySquadId);
  const trainingEvents = dayLog.events.filter(
    (e): e is TrainingEvent => e.kind === "training" && e.squadId === mySquadId,
  );
  const restEvents = dayLog.events.filter(
    (e): e is RestEvent => e.kind === "rest" && e.squadId === mySquadId,
  );

  // Collect development changes for my squad's players only
  const myDevChanges: PlayerDevelopmentChange[] = [];
  for (const ev of matchEvents) {
    const isMyMatch = ev.home === mySquadId || ev.away === mySquadId;
    if (!isMyMatch) continue;
    for (const dc of ev.developmentChanges ?? []) {
      const side = ev.playerTeams?.[dc.playerId];
      const playerIsHome = side === "home" && ev.home === mySquadId;
      const playerIsAway = side === "away" && ev.away === mySquadId;
      if (playerIsHome || playerIsAway) myDevChanges.push(dc);
    }
  }

  const seasonEyebrow = seasonLabel(save?.season?.year);

  return (
    <Modal
      open
      onClose={onDismiss}
      size="lg"
      panelClassName="h-[80vh] max-h-[80vh] min-h-0 flex flex-col overflow-hidden"
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <div className="relative shrink-0 px-6 pt-6 pb-4 border-b border-border/80 bg-gradient-to-b from-card/90 to-card/50">
          <button
            type="button"
            onClick={onDismiss}
            className="absolute top-4 right-4 p-2 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer bg-transparent border-0"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
          <div className="text-center pr-10">
            <p className="text-[11px] font-black tracking-[0.22em] text-emerald-400/90 uppercase mb-2 m-0">
              {weekdayUpper(dayLog.date)} // {seasonEyebrow}
            </p>
            <h2 className="text-2xl sm:text-3xl font-black italic font-display text-foreground uppercase tracking-tight m-0 glow-text">
              Day Summary
            </h2>
            <p className="text-xs text-muted-foreground m-0 mt-2">{formatDate(dayLog.date)}</p>
          </div>
        </div>

        {/* Body — scrolls when content exceeds available space */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6 space-y-8">
          {matchEvents.length > 0 && (
            <section>
              <h3 className="text-xs font-black text-primary uppercase tracking-widest mb-3 font-display">
                Matches ({matchEvents.length})
              </h3>
              <div className="space-y-3">
                {matchEvents.map((e) => (
                  <EventCard key={e.fixtureId} event={e} leagues={leagues} />
                ))}
              </div>
            </section>
          )}

          {myDevChanges.length > 0 && (
            <section>
              <DevChangesCard changes={myDevChanges} />
            </section>
          )}

          {trainingEvents.length > 0 && (
            <section className="space-y-4">
              <DayModeBadge mode="training" />
              {trainingEvents.map((e) => (
                <SquadTrainingRestCard
                  key={`training-${e.squadId}`}
                  mode="training"
                  teamName={teamDisplayNameFromLeagues(e.squadId, leagues)}
                  effects={e.effects ?? []}
                  playerById={playerById}
                />
              ))}
            </section>
          )}

          {restEvents.length > 0 && (
            <section className="space-y-4">
              <DayModeBadge mode="rest" />
              {restEvents.map((e) => (
                <SquadTrainingRestCard
                  key={`rest-${e.squadId}`}
                  mode="rest"
                  teamName={teamDisplayNameFromLeagues(e.squadId, leagues)}
                  effects={e.effects ?? []}
                  playerById={playerById}
                />
              ))}
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 px-6 py-5 border-t border-border/80 bg-card/50 flex items-center justify-end gap-3 flex-wrap">
          {myMatch && (
            <a
              href={`/match-result?date=${encodeURIComponent(dayLog.date)}`}
              className="mr-auto text-sm font-bold text-primary hover:text-primary/90 no-underline hover:underline transition-colors"
            >
              Full match report →
            </a>
          )}
          <button
            type="button"
            onClick={onDismiss}
            className="min-w-[200px] px-8 py-3 rounded-xl bg-primary text-primary-foreground font-black text-sm uppercase tracking-[0.15em] transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary cursor-pointer border-0"
          >
            Continue »
          </button>
        </div>
      </div>
    </Modal>
  );
}
