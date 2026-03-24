import { useState, useEffect } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { loadSession } from "@/GameInterface/gameSession";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { Modal } from "@/GameInterface/Components/Modal";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { TransferRecord } from "@/types/transferTypes";

export function rawTransferOfferValue(avg: number, age: number): number {
  const base = avg * avg * 0.8;
  const ageFactor = age <= 24 ? 1.3 : age <= 28 ? 1.0 : age <= 32 ? 0.7 : 0.4;
  return Math.round(base * ageFactor) * 1_000_000;
}

export function formatTransferFee(fee: number): string {
  const m = fee / 1_000_000;
  if (m >= 100) return `£${Math.round(m)}M`;
  if (m >= 1) return `£${m.toFixed(1)}M`;
  return `£${(fee / 1000).toFixed(0)}K`;
}

interface Props {
  player: DisplayPlayer | null;
  onClose: () => void;
  /** Extra work after a transfer completes (e.g. scout list refresh). Runs after `refresh()`. */
  onTransferComplete?: (record: TransferRecord) => void;
}

export function PlayerOfferModal({ player, onClose, onTransferComplete }: Props) {
  const { refresh } = useGameSave();
  const [offerFee, setOfferFee] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<TransferRecord | null>(null);

  useEffect(() => {
    if (player) {
      setOfferFee(rawTransferOfferValue(player.avg, player.age));
      setResult(null);
    }
  }, [player]);

  if (!player) return null;

  async function submitOffer() {
    if (submitting) return;
    const session = loadSession();
    if (!session) return;

    if (!player.squadId) {
      alert("Cannot make offer: missing club information.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/saves/${session.saveId}/transfers`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          playerId: player.id,
          fromSquadId: player.squadId,
          fee: offerFee,
        }),
      });

      if (!res.ok) {
        const err = await res.json() as { error: string };
        alert(err.error ?? "Transfer failed");
        return;
      }

      const { record } = await res.json() as {
        record: TransferRecord;
        newClubMoney: number;
      };

      setResult(record);
      void refresh();
      if (record.status === "accepted") {
        onTransferComplete?.(record);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal open onClose={onClose} size="sm">
      <div className="flex flex-col">
        <div className="px-6 py-4 border-b border-border bg-card/50">
          <h2 className="text-lg font-black font-display text-foreground uppercase tracking-wider m-0">
            Make an Offer
          </h2>
          <p className="text-xs text-muted-foreground m-0 mt-0.5">
            {player.name} · {player.pos} · {player.age}y · {player.club}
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
                    max={Math.max(rawTransferOfferValue(player.avg, player.age) * 3, 10_000_000)}
                    step={500_000}
                    value={offerFee}
                    onChange={(e) => setOfferFee(Number(e.target.value))}
                    className="flex-1 accent-primary"
                  />
                  <span className="text-xl font-black font-display text-primary w-24 text-right">
                    {formatTransferFee(offerFee)}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 m-0">
                  Est. value: <span className="text-foreground/80 font-semibold">{player.value}</span>
                </p>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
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
                    {player.name} has joined your squad for {formatTransferFee(result.fee)}.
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
                onClick={onClose}
                className="mt-5 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm uppercase tracking-wider glow-primary cursor-pointer border-0"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
