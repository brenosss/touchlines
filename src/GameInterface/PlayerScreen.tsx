import { useState, useEffect, useMemo } from "react";
import { ArrowLeft, UserPlus } from "lucide-react";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { toDisplayPlayer } from "@/GameInterface/playerHelpers";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import { PlayerCard } from "@/GameInterface/Dashboard/PlayerCard";
import { ClubLogo, clubLogoUrl } from "@/GameInterface/Components/ClubLogo";
import { PlayerOfferModal } from "@/GameInterface/Components/PlayerOfferModal";
import type { TransferRecord } from "@/types/transferTypes";

export function PlayerScreen({
  playerId,
  league,
  club,
}: {
  playerId: string;
  league: string;
  club: string;
}) {
  const { session, squad: mySquad, loading: saveLoading, refresh } = useGameSave();
  const [player, setPlayer] = useState<RosterPlayer | null>(null);
  const [squadName, setSquadName] = useState("");
  const [squadColors, setSquadColors] = useState<[string, string]>(["#555", "#888"]);
  const [loading, setLoading] = useState(true);
  const [offerTarget, setOfferTarget] = useState<DisplayPlayer | null>(null);

  useEffect(() => {
    if (saveLoading) return;
    if (!session) {
      window.location.href = "/new-game";
      return;
    }
    const isMyClub = league === session.leagueSlug && club === session.clubSlug;
    if (isMyClub && mySquad) {
      const found = mySquad.players.find((p) => p.id === playerId) ?? null;
      setPlayer(found);
      setSquadName(mySquad.name);
      setSquadColors(mySquad.colors);
      setLoading(false);
      return;
    }
    fetch(`/api/saves/${session.saveId}/squad/${league}/${club}`)
      .then((r) => r.json())
      .then((data: Squad) => {
        const found = data.players.find((p) => p.id === playerId) ?? null;
        setPlayer(found);
        setSquadName(data.name);
        setSquadColors(data.colors);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [league, club, playerId, session, mySquad, saveLoading]);

  const displayPlayer = useMemo((): DisplayPlayer | null => {
    if (!player || !squadName) return null;
    const dp = toDisplayPlayer(player, squadName);
    return { ...dp, leagueSlug: league, clubSlug: club };
  }, [player, squadName, league, club]);

  const mySquadId = session ? `${session.leagueSlug}_${session.clubSlug}` : "";
  const isOwnPlayer = !!player && player.squadId === mySquadId;

  const backTo = `/squad/${league}/${club}`;

  function handleTransferComplete(record: TransferRecord) {
    if (record.status !== "accepted") return;
    void refresh();
    window.location.href = "/dashboard";
  }

  if (saveLoading || loading) {
    return <p className="text-muted-foreground text-sm p-6">Loading player...</p>;
  }

  if (!player || !displayPlayer) {
    return (
      <div className="space-y-4 max-w-2xl p-6">
        <a
          href={backTo}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline w-fit"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="text-sm uppercase tracking-wider">Back to squad</span>
        </a>
        <p className="text-muted-foreground text-sm">Player not found.</p>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 lg:p-8 pb-12 overflow-auto">
      <div className="max-w-6xl mx-auto space-y-5 md:space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a
            href={backTo}
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all font-semibold no-underline shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-sm uppercase tracking-wider">Back</span>
          </a>
          {!isOwnPlayer && (
            <button
              type="button"
              onClick={() => setOfferTarget(displayPlayer)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-black uppercase tracking-wider glow-primary hover:scale-[1.02] transition-all cursor-pointer border-0 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              Make offer
            </button>
          )}
        </div>

        <a
          href={backTo}
          className="card-arcade rounded-xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center gap-4 md:gap-6 border border-border hover:border-primary/40 transition-colors no-underline group"
        >
          <ClubLogo
            logoUrl={clubLogoUrl(league, club)}
            primaryColor={squadColors[0]}
            secondaryColor={squadColors[1]}
            className="w-14 h-14 md:w-16 md:h-16 rounded-full shrink-0 border border-border/50"
            imgClassName="w-full h-full object-contain p-1"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[10px] md:text-xs font-bold text-muted-foreground uppercase tracking-wider m-0">
              Current team
            </p>
            <p className="text-lg md:text-xl font-black text-foreground font-display truncate m-0 group-hover:text-primary transition-colors">
              {squadName}
            </p>
            <p className="text-xs text-primary font-semibold m-0 mt-1">Open squad page →</p>
          </div>
        </a>

        <PlayerCard player={displayPlayer} layout="wide" />
      </div>

      <PlayerOfferModal
        player={offerTarget}
        onClose={() => setOfferTarget(null)}
        onTransferComplete={handleTransferComplete}
      />
    </div>
  );
}
