import { useState, useEffect } from "react";
import { ArrowLeft, CheckCircle2, XCircle } from "lucide-react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { ScoutFilters } from "@/GameInterface/Scout/ScoutFilters";
import type { ScoutFilterState } from "@/GameInterface/Scout/ScoutFilters";
import { ScoutTable } from "@/GameInterface/Scout/ScoutTable";
import { loadSession, updateSessionMoney } from "@/GameInterface/gameSession";
import { toDisplayPlayer } from "@/GameInterface/playerHelpers";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { Squad } from "@/types/playerTypes";
import { Modal } from "@/GameInterface/Components/Modal";
import type { TransferRecord } from "@/types/transferTypes";

// Compute raw £ value matching the backend formula
function rawValue(avg: number, age: number): number {
  const base      = avg * avg * 0.8;
  const ageFactor = age <= 24 ? 1.3 : age <= 28 ? 1.0 : age <= 32 ? 0.7 : 0.4;
  return Math.round(base * ageFactor) * 1_000_000;
}

function formatFee(fee: number): string {
  const m = fee / 1_000_000;
  if (m >= 100) return `£${Math.round(m)}M`;
  if (m >= 1)   return `£${m.toFixed(1)}M`;
  return `£${(fee / 1000).toFixed(0)}K`;
}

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

  const [allPlayers, setAllPlayers]     = useState<DisplayPlayer[]>([]);
  const [loading, setLoading]           = useState(true);
  const [mySquadId, setMySquadId]       = useState<string>("");

  // Offer modal state
  const [offerTarget, setOfferTarget]   = useState<DisplayPlayer | null>(null);
  const [offerFee, setOfferFee]         = useState<number>(0);
  const [submitting, setSubmitting]     = useState(false);
  const [result, setResult]             = useState<TransferRecord | null>(null);

  useEffect(() => {
    const session = loadSession();
    if (!session) { window.location.href = "/new-game"; return; }

    fetch(`/api/saves/${session.saveId}/all-squads`)
      .then((r) => r.json())
      .then((squads: Squad[]) => {
        const myId = `${session.leagueSlug}_${session.clubSlug}`;
        setMySquadId(myId);
        const players: DisplayPlayer[] = [];
        for (const squad of squads) {
          for (const p of squad.players) players.push(toDisplayPlayer(p, squad.name));
        }
        setAllPlayers(players);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  function openOffer(player: DisplayPlayer) {
    setOfferTarget(player);
    setOfferFee(rawValue(player.avg, player.age));
    setResult(null);
  }

  function closeOffer() {
    setOfferTarget(null);
    setResult(null);
  }

  async function submitOffer() {
    if (!offerTarget || submitting) return;
    const session = loadSession();
    if (!session) return;

    setSubmitting(true);
    try {
      const res = await fetch(`/api/saves/${session.saveId}/transfers`, {
        method:  "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          playerId:    offerTarget.id,
          fromSquadId: offerTarget.squadId,
          fee:         offerFee,
        }),
      });

      if (!res.ok) {
        const err = await res.json() as { error: string };
        alert(err.error ?? "Transfer failed");
        return;
      }

      const { record, newClubMoney } = await res.json() as {
        record: TransferRecord;
        newClubMoney: number;
      };

      setResult(record);
      updateSessionMoney(newClubMoney);

      // If accepted, refresh player list (player moved squad)
      if (record.status === "accepted") {
        fetch(`/api/saves/${session.saveId}/all-squads/${session.leagueSlug}`)
          .then((r) => r.json())
          .then((squads: Squad[]) => {
            const players: DisplayPlayer[] = [];
            for (const squad of squads) {
              for (const p of squad.players) players.push(toDisplayPlayer(p, squad.name));
            }
            setAllPlayers(players);
          });
      }
    } finally {
      setSubmitting(false);
    }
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
          onOffer={openOffer}
        />
      </div>

      <StatusBar />

      {/* Offer Modal */}
      {offerTarget && (
        <Modal open onClose={closeOffer} size="sm">
          <div className="flex flex-col">
            <div className="px-6 py-4 border-b border-border bg-card/50">
              <h2 className="text-lg font-black font-display text-foreground uppercase tracking-wider m-0">
                Make an Offer
              </h2>
              <p className="text-xs text-muted-foreground m-0 mt-0.5">
                {offerTarget.name} · {offerTarget.pos} · {offerTarget.age}y · {offerTarget.club}
              </p>
            </div>

            <div className="p-6 space-y-5">
              {!result ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                      Transfer Fee
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={1_000_000}
                        max={Math.max(rawValue(offerTarget.avg, offerTarget.age) * 3, 10_000_000)}
                        step={500_000}
                        value={offerFee}
                        onChange={(e) => setOfferFee(Number(e.target.value))}
                        className="flex-1 accent-primary"
                      />
                      <span className="text-xl font-black font-display text-primary w-24 text-right">
                        {formatFee(offerFee)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1 m-0">
                      Est. value: <span className="text-foreground/80 font-semibold">{offerTarget.value}</span>
                    </p>
                  </div>

                  <div className="flex gap-3 pt-2">
                    <button
                      type="button"
                      onClick={closeOffer}
                      className="flex-1 py-2.5 rounded-xl border border-border text-sm font-bold uppercase tracking-wider text-muted-foreground hover:bg-muted/30 transition-colors cursor-pointer bg-transparent"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={submitOffer}
                      disabled={submitting}
                      className="flex-1 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold uppercase tracking-wider glow-primary hover:scale-[1.02] transition-all cursor-pointer border-0 disabled:opacity-60"
                    >
                      {submitting ? "Sending…" : "Send Offer"}
                    </button>
                  </div>
                </>
              ) : (
                <div className="text-center py-4">
                  {result.status === "accepted" ? (
                    <>
                      <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
                      <p className="text-base font-black text-emerald-400 m-0">{result.reason}</p>
                      <p className="text-sm text-muted-foreground mt-1 m-0">
                        {offerTarget.name} has joined your squad for {formatFee(result.fee)}.
                      </p>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
                      <p className="text-base font-black text-red-400 m-0">Offer Rejected</p>
                      <p className="text-sm text-muted-foreground mt-1 m-0">{result.reason}</p>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={closeOffer}
                    className="mt-5 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm uppercase tracking-wider glow-primary cursor-pointer border-0"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
