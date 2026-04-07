import { useCallback, useEffect, useState } from "react";
import { Loader2, Tag, Trash2 } from "lucide-react";
import { loadSession } from "@/GameInterface/gameSession";
import type { SellCandidate } from "@/types/transferMarketTypes";
import type { RosterPlayer, Squad } from "@/types/playerTypes";
import { getMainRole, getPositionColor, MAIN_ROLE_ABBR } from "@/GameInterface/positionHelpers";

export function MySellList() {
  const session = loadSession();
  const saveId = session?.saveId;
  const leagueSlug = session?.leagueSlug;
  const clubSlug = session?.clubSlug;

  const [candidates, setCandidates] = useState<SellCandidate[]>([]);
  const [squad, setSquad] = useState<Squad | null>(null);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  /** Primitives only — `loadSession()` returns a new object every render, so never depend on `session`. */
  const load = useCallback(async () => {
    if (!saveId || !leagueSlug || !clubSlug) {
      setLoading(false);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const [listRes, squadRes] = await Promise.all([
        fetch(`/api/saves/${saveId}/sell-list`),
        fetch(`/api/saves/${saveId}/squad/${leagueSlug}/${clubSlug}`),
      ]);
      if (!listRes.ok) throw new Error("Could not load sell list");
      if (!squadRes.ok) throw new Error("Could not load squad");
      const list = (await listRes.json()) as SellCandidate[];
      const sq = (await squadRes.json()) as Squad;
      setCandidates(list);
      setSquad(sq);
    } catch {
      setError("Something went wrong loading your list.");
    } finally {
      setLoading(false);
    }
  }, [saveId, leagueSlug, clubSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function removeFromList(playerId: string) {
    if (!saveId || removingId) return;
    setRemovingId(playerId);
    setError(null);
    try {
      const res = await fetch(`/api/saves/${saveId}/sell-list`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId }),
      });
      if (!res.ok) throw new Error("Remove failed");
      const { playerSellList } = (await res.json()) as { playerSellList: SellCandidate[] };
      setCandidates(playerSellList);
    } catch {
      setError("Could not update the list. Try again.");
    } finally {
      setRemovingId(null);
    }
  }

  if (!session) {
    return (
      <div className="card-arcade rounded-xl p-12 border-glow text-center">
        <p className="text-muted-foreground text-sm m-0">No save loaded.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="card-arcade rounded-xl p-12 text-center flex flex-col items-center gap-3">
        <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden />
        <p className="text-muted-foreground text-sm m-0">Loading your sell list…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="card-arcade rounded-xl p-8 border-glow border-destructive/40 text-center space-y-3">
        <p className="text-destructive text-sm m-0">{error}</p>
        <button
          type="button"
          onClick={() => void load()}
          className="text-sm font-bold text-primary hover:underline cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (candidates.length === 0) {
    return (
      <div className="card-arcade rounded-xl p-12 border-glow text-center space-y-2">
        <Tag className="w-10 h-10 mx-auto text-muted-foreground opacity-50" aria-hidden />
        <p className="text-muted-foreground text-sm m-0 max-w-md mx-auto">
          No players listed for sale. Open the dashboard, pick a player in your squad, and use{" "}
          <strong className="text-foreground">List for sale</strong> to add them here.
        </p>
      </div>
    );
  }

  const byId = new Map<string, RosterPlayer>();
  (squad?.players ?? []).forEach((p) => byId.set(p.id, p));

  const playerHref = (playerId: string) =>
    `/player/${encodeURIComponent(leagueSlug!)}/${encodeURIComponent(clubSlug!)}/${encodeURIComponent(playerId)}`;

  return (
    <div className="card-arcade rounded-xl border-glow overflow-hidden">
      <div className="p-4 border-b border-border flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
          <Tag className="w-4 h-4 text-primary" />
        </div>
        <h3 className="font-bold uppercase tracking-wider text-foreground m-0">Listed for sale</h3>
        <span className="ml-auto text-xs bg-muted px-2 py-1 rounded-full text-muted-foreground">{candidates.length}</span>
      </div>
      <ul className="divide-y divide-border m-0 p-0 list-none">
        {candidates.map((c) => {
          const p = byId.get(c.playerId);
          const name = p?.name ?? `Player ${c.playerId.slice(0, 8)}…`;
          const pos = p?.positions?.[0] ?? "—";
          const role = getMainRole(pos);
          const busy = removingId === c.playerId;

          return (
            <li key={c.playerId} className="p-4 hover:bg-muted/30 transition-colors flex items-center gap-4">
              <div
                className={`px-2 py-1 rounded text-[10px] font-black shrink-0 w-10 text-center ${getPositionColor(pos)}`}
              >
                {MAIN_ROLE_ABBR[role]}
              </div>
              <div className="flex-1 min-w-0">
                <a
                  href={playerHref(c.playerId)}
                  className="font-bold text-foreground hover:text-primary hover:underline no-underline"
                >
                  {name}
                </a>
                <p className="text-[11px] text-muted-foreground m-0 mt-0.5">
                  Selling priority {Math.round(c.priority * 100)}%
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void removeFromList(c.playerId)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-semibold
                  border border-border bg-muted/50 text-muted-foreground hover:text-destructive hover:border-destructive/50
                  hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                title="Remove from sale list"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="w-4 h-4" aria-hidden />
                )}
                <span className="hidden sm:inline">Remove</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
