import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { ScoutFilters } from "@/GameInterface/Scout/ScoutFilters";
import type { ScoutFilterState } from "@/GameInterface/Scout/ScoutFilters";
import { ScoutTable } from "@/GameInterface/Scout/ScoutTable";
import { loadSession } from "@/GameInterface/gameSession";
import { PlayerOfferModal } from "@/GameInterface/Components/PlayerOfferModal";
import { toDisplayPlayer, resolveSquadIdFromLeagues } from "@/GameInterface/playerHelpers";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { Squad } from "@/types/playerTypes";
import type { TransferRecord } from "@/types/transferTypes";

export function ScoutScreen() {
  const [filters, setFilters] = useState<ScoutFilterState>({
    name: "",
    position: "all",
    minAge: 16,
    maxAge: 40,
    minAvg: 0,
    maxAvg: 10,
    minSalary: 0,
    maxSalary: 100000,
    phase: "all",
    training: "all",
    moral: "all",
  });

  const [allPlayers, setAllPlayers] = useState<DisplayPlayer[]>([]);
  const [loading, setLoading] = useState(true);
  const [mySquadId, setMySquadId] = useState<string>("");
  const [offerTarget, setOfferTarget] = useState<DisplayPlayer | null>(null);

  useEffect(() => {
    const session = loadSession();
    if (!session) { window.location.href = "/new-game"; return; }

    Promise.all([
      fetch(`/api/saves/${session.saveId}/all-squads`).then((r) => r.json() as Promise<Squad[]>),
      fetch("/api/leagues").then((r) => r.json() as Promise<{ slug: string }[]>),
    ])
      .then(([squads, leagues]) => {
        const myId = `${session.leagueSlug}_${session.clubSlug}`;
        setMySquadId(myId);
        const leagueSlugs = leagues.map((l) => l.slug);
        const players: DisplayPlayer[] = [];
        for (const squad of squads) {
          const resolved = resolveSquadIdFromLeagues(squad.id, leagueSlugs);
          for (const p of squad.players) {
            const dp = toDisplayPlayer(p, squad.name);
            players.push(
              resolved
                ? { ...dp, leagueSlug: resolved.leagueSlug, clubSlug: resolved.clubSlug }
                : dp,
            );
          }
        }
        setAllPlayers(players);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function refreshScoutPlayersAfterTransfer(record: TransferRecord) {
    if (record.status !== "accepted") return;
    const session = loadSession();
    if (!session) return;
    Promise.all([
      fetch(`/api/saves/${session.saveId}/all-squads`).then((r) => r.json() as Promise<Squad[]>),
      fetch("/api/leagues").then((r) => r.json() as Promise<{ slug: string }[]>),
    ]).then(([squads, leagues]) => {
      const leagueSlugs = leagues.map((l) => l.slug);
      const players: DisplayPlayer[] = [];
      for (const squad of squads) {
        const resolved = resolveSquadIdFromLeagues(squad.id, leagueSlugs);
        for (const p of squad.players) {
          const dp = toDisplayPlayer(p, squad.name);
          players.push(
            resolved
              ? { ...dp, leagueSlug: resolved.leagueSlug, clubSlug: resolved.clubSlug }
              : dp,
          );
        }
      }
      setAllPlayers(players);
    });
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <div className="flex-1 p-4 flex flex-col gap-4 overflow-auto">
        <div className="flex items-center gap-4">
          <a
            href="/dashboard"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm uppercase tracking-wider">Back</span>
          </a>
          <h1 className="text-2xl font-black font-display text-foreground uppercase tracking-wider m-0">
            Scout <span className="text-primary glow-text">Database</span>
          </h1>
        </div>

        <ScoutFilters filters={filters} setFilters={setFilters} />
        <ScoutTable
          filters={filters}
          players={allPlayers}
          loading={loading}
          mySquadId={mySquadId}
          onOffer={setOfferTarget}
        />
      </div>

      <StatusBar />

      <PlayerOfferModal
        player={offerTarget}
        onClose={() => setOfferTarget(null)}
        onTransferComplete={refreshScoutPlayersAfterTransfer}
      />
    </div>
  );
}
