import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import type { RosterPlayer, Squad } from "@/types/playerTypes";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { ClubLogo, clubLogoUrl } from "@/GameInterface/Components/ClubLogo";
import { getPositionColor, getPositionGroup, getMainRole, MAIN_ROLE_ABBR, POSITION_GROUP_ORDER } from "@/GameInterface/positionHelpers";
import { AvgBadge } from "@/GameInterface/Components/AvgBadge";
import { computeWeightedScore } from "@/GameInterface/playerHelpers";

function groupByPosition(players: RosterPlayer[]): Map<string, RosterPlayer[]> {
  const map = new Map<string, RosterPlayer[]>();
  for (const p of players) {
    const group = getPositionGroup(p.positions[0] ?? "");
    const list = map.get(group) ?? [];
    list.push(p);
    map.set(group, list);
  }
  const ordered = new Map<string, RosterPlayer[]>();
  for (const g of POSITION_GROUP_ORDER) {
    const list = map.get(g);
    if (list) ordered.set(g, list);
  }
  return ordered;
}

function avgStat(player: RosterPlayer): number {
  return Math.round(computeWeightedScore(player.stats, player.positions[0] ?? "CM") * 10) / 10;
}

export function SquadScreen({ league, club }: { league: string; club: string }) {
  const { session, squad: mySquad, loading: saveLoading } = useGameSave();
  const [squad, setSquad] = useState<Squad | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (saveLoading) return;
    if (!session) {
      window.location.href = "/new-game";
      return;
    }
    setLoading(true);
    setError(false);
    const isMyClub = league === session.leagueSlug && club === session.clubSlug;
    if (isMyClub && mySquad) {
      setSquad(mySquad);
      setLoading(false);
      return;
    }
    fetch(`/api/saves/${session.saveId}/squad/${league}/${club}`)
      .then((r) => {
        if (!r.ok) throw new Error("not found");
        return r.json();
      })
      .then((data: Squad) => {
        setSquad(data);
        setLoading(false);
      })
      .catch(() => {
        setError(true);
        setLoading(false);
      });
  }, [league, club, session, mySquad, saveLoading]);

  if (saveLoading || loading) {
    return <p className="text-muted-foreground text-sm p-6">Loading squad...</p>;
  }

  if (error || !squad) {
    return (
      <div className="p-6 space-y-4">
        <a
          href={`/leagues/${league}`}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm uppercase tracking-wider">Back</span>
        </a>
        <p className="text-muted-foreground text-sm">Squad not found.</p>
      </div>
    );
  }

  const byPosition = groupByPosition(squad.players);

  return (
    <div className="p-4 overflow-auto">
      <div className="max-w-4xl mx-auto space-y-6">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <a
              href={`/leagues/${league}`}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="text-sm uppercase tracking-wider">Back</span>
            </a>
            <div className="flex items-center gap-3">
              <ClubLogo
                logoUrl={clubLogoUrl(league, club)}
                primaryColor={squad.colors[0]}
                secondaryColor={squad.colors[1]}
                className="w-10 h-10 rounded-full shrink-0"
                imgClassName="w-full h-full object-contain p-0.5"
              />
              <h1 className="text-2xl font-black font-display text-foreground uppercase tracking-wider">
                {squad.name}
              </h1>
            </div>
          </div>
          <div className="text-sm text-muted-foreground font-semibold">
            {squad.players.length} players
          </div>
        </div>

        {/* Players by group */}
        <div className="space-y-4">
          {Array.from(byPosition.entries()).map(([group, players]) => (
            <div key={group} className="card-arcade rounded-xl overflow-hidden">
              <div className="px-4 py-2.5 bg-muted/30 border-b border-border">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {group}
                </span>
              </div>
              <div className="divide-y divide-border/40">
                {players.map((player) => {
                  const avg = avgStat(player);
                  return (
                    <div
                      key={player.id}
                      className="flex items-center px-4 py-2.5 hover:bg-muted/20 transition-colors text-sm"
                    >
                      <div className={`w-12 text-[11px] font-black ${getPositionColor(player.positions[0] ?? "")}`}>
                        {MAIN_ROLE_ABBR[getMainRole(player.positions[0] ?? "")]}
                      </div>
                      <div className="flex-1 font-semibold truncate">
                        <a
                          href={`/player/${encodeURIComponent(league)}/${encodeURIComponent(club)}/${encodeURIComponent(player.id)}`}
                          className="text-foreground hover:text-primary hover:underline no-underline"
                        >
                          {player.name}
                        </a>
                      </div>
                      <div className="w-8 text-center text-muted-foreground text-xs font-medium">
                        {player.age}
                      </div>
                      <div className="w-28 text-xs text-muted-foreground truncate text-right pr-4">
                        {player.profile.archetype}
                      </div>
                      <AvgBadge value={avg} />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
