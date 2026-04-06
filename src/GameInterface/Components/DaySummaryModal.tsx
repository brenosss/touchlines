import { Trophy, Dumbbell, Moon, X, TrendingUp, TrendingDown } from "lucide-react";
import type { DayLog, DayEvent, MatchEvent, TrainingEvent, RestEvent, PlayerDevelopmentChange } from "@/types/dayLogTypes";
import type { LeagueData } from "@/types/playerTypes";
import { Modal } from "@/GameInterface/Components/Modal";
import { teamDisplayNameFromLeagues } from "@/GameInterface/teamDisplayName";

interface Props {
  dayLog: DayLog;
  onDismiss: () => void;
  mySquadId: string;
  leagues: LeagueData[];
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

function MatchCard({ event, leagues }: { event: MatchEvent; leagues: LeagueData[] }) {
  const homeName = teamDisplayNameFromLeagues(event.home, leagues);
  const awayName = teamDisplayNameFromLeagues(event.away, leagues);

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
          <div className="flex-1 text-right">
            <span className="text-sm font-semibold text-foreground">{homeName}</span>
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
          <div className="flex-1 text-left">
            <span className="text-sm font-semibold text-foreground">{awayName}</span>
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

function TrainingCard({ event, leagues }: { event: TrainingEvent; leagues: LeagueData[] }) {
  const teamName = teamDisplayNameFromLeagues(event.squadId, leagues);

  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-secondary/20">
        <Dumbbell className="w-3.5 h-3.5 text-muted-foreground" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Training
        </span>
        <span className="text-[10px] font-semibold text-foreground ml-auto">{teamName}</span>
      </div>

      <div className="px-4 py-3">
        <div className="space-y-1.5">
          {event.effects.map((e, i) => (
            <div key={i} className="flex items-center justify-between text-[11px]">
              <span className="text-foreground/80 truncate flex-1">{e.name}</span>
              <div className="flex items-center gap-3 shrink-0">
                <DeltaBadge label="FIT" value={e.fitnessDelta} />
 ()                <DeltaBadge label="TRN" value={e.trainingPoints} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function RestCard({ event, leagues }: { event: RestEvent; leagues: LeagueData[] }) {
  const teamName = teamDisplayNameFromLeagues(event.squadId, leagues);
  return (
    <div className="card-arcade rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-secondary/20">
        <Moon className="w-3.5 h-3.5 text-indigo-400" />
        <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Rest Day
        </span>
        <span className="text-[10px] font-semibold text-foreground ml-auto">{teamName}</span>
      </div>
      <div className="px-4 py-3">
        <div className="space-y-1.5">
          {event.effects.map((e, i) => (
            <div key={i} className="flex items-center justify-between text-[11px]">
              <span className="text-foreground/80 truncate flex-1">{e.name}</span>
              <div className="flex items-center gap-3 shrink-0">
                <DeltaBadge label="FIT" value={e.fitnessDelta} />
                <DeltaBadge label="TRN" value={e.pointsDelta} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DeltaBadge({ label, value }: { label: string; value: number }) {
  const color = value > 0 ? "text-emerald-400" : value < 0 ? "text-red-400" : "text-muted-foreground";
  const sign = value > 0 ? "+" : "";
  return (
    <span className="flex items-center gap-1">
      <span className="text-muted-foreground/50 uppercase tracking-wider text-[9px]">{label}</span>
      <span className={`font-bold tabular-nums ${color}`}>
        {sign}{value.toFixed(1)}
      </span>
    </span>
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
    case "match":    return <MatchCard    event={event} leagues={leagues} />;
    case "training": return <TrainingCard event={event} leagues={leagues} />;
    case "rest":     return <RestCard     event={event} leagues={leagues} />;
    default:         return null;
  }
}

export function DaySummaryModal({ dayLog, onDismiss, mySquadId, leagues }: Props) {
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

  return (
    <Modal open onClose={onDismiss} size="lg">
      <div className="flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-card/50">
          <div>
            <h2 className="text-lg font-black font-display text-foreground uppercase tracking-wider m-0">
              Day Summary
            </h2>
            <p className="text-xs text-muted-foreground m-0 mt-0.5">
              {formatDate(dayLog.date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="p-2 rounded-lg hover:bg-muted/50 transition-colors cursor-pointer bg-transparent border-0"
          >
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6">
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
            <section>
              <h3 className="text-xs font-black text-muted-foreground uppercase tracking-widest mb-3 font-display">
                Training ({trainingEvents.length})
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {trainingEvents.map((e) => (
                  <EventCard key={e.squadId} event={e} leagues={leagues} />
                ))}
              </div>
            </section>
          )}

          {restEvents.length > 0 && (
            <section>
              <h3 className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-3 font-display">
                Rest Day
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {restEvents.map((e) => (
                  <EventCard key={e.squadId} event={e} leagues={leagues} />
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-border bg-card/50 flex items-center justify-end gap-3 flex-wrap">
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
            className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm uppercase tracking-wider transition-all hover:scale-[1.02] active:scale-[0.98] glow-primary cursor-pointer border-0"
          >
            Continue
          </button>
        </div>
      </div>
    </Modal>
  );
}
