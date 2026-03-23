import { Shield, Zap } from "lucide-react";
import type { Squad } from "@/types/playerTypes";
import type { Fixture } from "@/types/calendarTypes";
import type { GameSession } from "@/GameInterface/gameSession";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import { PlayerCard } from "@/GameInterface/Dashboard/PlayerCard";
import { ClubIdentity, ClubGradientAccent } from "@/GameInterface/Components/ClubIdentity";

interface Props {
  session: GameSession;
  squad: Squad | null;
  selectedPlayer: DisplayPlayer | null;
  fixtures: Fixture[];
  currentDate: string;
  mySquadId: string;
  leagueSlug: string;
}

function parseDate(dateStr: string): number {
  // Use noon to avoid DST edge cases
  return new Date(dateStr + "T12:00:00").getTime();
}

function formatDateLabel(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

function squadIdToName(squadId: string, leagueSlug: string): string {
  const clubSlug = squadId.startsWith(leagueSlug + "_")
    ? squadId.slice(leagueSlug.length + 1)
    : squadId;
  return clubSlug
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function getNextFixture(fixtures: Fixture[], mySquadId: string, currentDate: string): Fixture | null {
  if (!currentDate) return null;
  const now = parseDate(currentDate);

  const upcoming = fixtures
    .filter((f) => (f.home === mySquadId || f.away === mySquadId) && parseDate(f.date) >= now)
    .sort((a, b) => parseDate(a.date) - parseDate(b.date));

  return upcoming[0] ?? null;
}

export function ClubSidebar({
  session,
  squad,
  selectedPlayer,
  fixtures,
  currentDate,
  mySquadId,
  leagueSlug,
}: Props) {
  const money = squad ? `€${(squad.money / 1_000_000).toFixed(0)}M` : "—";
  const playerCount = squad?.players.length ?? 0;
  const nextFixture = getNextFixture(fixtures, mySquadId, currentDate);
  const isHome = nextFixture ? nextFixture.home === mySquadId : false;
  const opponentId = nextFixture ? (isHome ? nextFixture.away : nextFixture.home) : "";
  const opponentName = nextFixture ? squadIdToName(opponentId, leagueSlug) : "";
  const venueLabel = nextFixture ? (isHome ? "Home" : "Away") : "";

  return (
    <aside className="w-72 border-r border-border bg-sidebar/80 backdrop-blur-sm p-4 flex flex-col gap-4 shrink-0 overflow-y-auto">
      <div className="pb-4 border-b border-sidebar-border">
        <ClubIdentity
          variant="sidebar"
          clubName={session.clubName}
          leagueName={session.leagueName}
          divisionName={session.leagueName}
          primaryColor={session.clubColors[0]}
          secondaryColor={session.clubColors[1]}
          logoUrl={`/api/logos/${session.leagueSlug}/${session.clubSlug}`}
        />
        <div className="mt-2 text-center">
          <p className="text-xs text-primary font-bold m-0">Manager Mode</p>
        </div>
        <div className="mt-2">
          <ClubGradientAccent
            primaryColor={session.clubColors[0]}
            secondaryColor={session.clubColors[1]}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <ConfidenceBar label="Board" value={75} />
        <ConfidenceBar label="Fans" value={75} />
      </div>

      {selectedPlayer && <PlayerCard player={selectedPlayer} />}

      <div className="mt-auto space-y-3">
        <div className="card-arcade rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Budget</span>
            <span className="text-lg font-black text-primary font-display">{money}</span>
          </div>
          <div className="flex items-center justify-between mt-1">
            <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">Squad</span>
            <span className="text-sm font-bold text-foreground">{playerCount} players</span>
          </div>
        </div>

        <div className="card-arcade rounded-xl p-4 border-glow">
          <div className="flex items-center gap-2 mb-3">
            <Zap className="w-4 h-4 text-primary" />
            <span className="text-xs font-black text-primary uppercase tracking-wider font-display">
              Next Match
            </span>
          </div>
          {!nextFixture ? (
            <div className="text-center">
              <p className="text-xs text-muted-foreground italic m-0">No match scheduled yet</p>
            </div>
          ) : (
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-foreground m-0 truncate">
                  {isHome ? "vs " : "@ "}
                  {opponentName}
                </p>
                <p className="text-xs text-muted-foreground font-medium m-0">
                  {nextFixture.competition} · Round {nextFixture.round}
                </p>
                <p className="text-xs text-primary font-bold uppercase m-0">{venueLabel}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-xs font-black text-primary font-display m-0">
                  {formatDateLabel(nextFixture.date)}
                </p>
              </div>
            </div>
          )}
        </div>

        <a
          href={`/squad/${session.leagueSlug}/${session.clubSlug}`}
          className="w-full py-3.5 bg-primary text-primary-foreground rounded-xl font-black uppercase tracking-wider transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 glow-primary cursor-pointer border-0 no-underline"
        >
          <Shield className="w-5 h-5" />
          View Full Squad
        </a>
      </div>
    </aside>
  );
}

function ConfidenceBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="card-arcade rounded-lg p-3">
      <div className="flex justify-between text-xs mb-2">
        <span className="text-muted-foreground font-semibold uppercase tracking-wider">
          {label}
        </span>
        <span className="text-primary font-black font-display">{value}%</span>
      </div>
      <div className="h-2 bg-muted/50 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-primary/80 to-primary rounded-full transition-all"
          style={{ width: `${value}%` }}
        />
      </div>
    </div>
  );
}

