import { useEffect, useState } from "react";
import { PageHeadline } from "@/GameInterface/Components/PageHeadline";
import { MyTransfers } from "@/GameInterface/Transfers/MyTransfers";
import { WorldTransfers } from "@/GameInterface/Transfers/WorldTransfers";
import { loadSession } from "@/GameInterface/gameSession";
import type { TransfersSplitResponse } from "@/types/transferTypes";

export function TransfersScreen() {
  const [activeTab, setActiveTab] = useState<"my" | "world">("my");
  const [club, setClub] = useState<TransfersSplitResponse["club"]>([]);
  const [world, setWorld] = useState<TransfersSplitResponse["world"]>([]);
  const [playerSquadId, setPlayerSquadId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      setLoading(false);
      return;
    }
    fetch(`/api/saves/${session.saveId}/transfers`)
      .then((r) => r.json())
      .then((data: TransfersSplitResponse) => {
        setClub(data.club ?? []);
        setWorld(data.world ?? []);
        setPlayerSquadId(data.playerSquadId ?? null);
      })
      .catch(() => {
        setClub([]);
        setWorld([]);
        setPlayerSquadId(null);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="flex-1 p-4 lg:p-6 overflow-auto">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeadline
          backHref="/dashboard"
          trailing={
            <div className="flex rounded-xl overflow-hidden border border-border bg-card/50">
              <button
                type="button"
                onClick={() => setActiveTab("my")}
                className={`px-6 py-2.5 text-sm font-bold uppercase tracking-wider transition-all cursor-pointer border-0 ${
                  activeTab === "my"
                    ? "bg-primary text-primary-foreground glow-primary-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50 bg-transparent"
                }`}
              >
                My Transfers
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("world")}
                className={`px-6 py-2.5 text-sm font-bold uppercase tracking-wider transition-all cursor-pointer border-0 ${
                  activeTab === "world"
                    ? "bg-primary text-primary-foreground glow-primary-sm"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/50 bg-transparent"
                }`}
              >
                World Transfers
              </button>
            </div>
          }
        >
          Transfer <span className="text-primary glow-text">Market</span>
        </PageHeadline>

        {loading ? (
          <div className="card-arcade rounded-xl p-12 text-center">
            <p className="text-muted-foreground text-sm m-0">Loading transfers…</p>
          </div>
        ) : activeTab === "my" ? (
          <MyTransfers records={club} playerSquadId={playerSquadId} />
        ) : (
          <WorldTransfers records={world} />
        )}
      </div>
    </main>
  );
}
