import { useState } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { MyTransfers } from "@/GameInterface/Transfers/MyTransfers";

export function TransfersScreen() {
  const [activeTab, setActiveTab] = useState<"my" | "world">("my");

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation />

      <main className="flex-1 p-4 lg:p-6 overflow-auto">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h1 className="text-2xl font-black font-display text-foreground uppercase tracking-wider m-0">
              Transfer <span className="text-primary glow-text">Market</span>
            </h1>

            <div className="flex rounded-xl overflow-hidden border border-border bg-card/50">
              <button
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
          </div>

          {activeTab === "my" ? (
            <MyTransfers />
          ) : (
            <div className="card-arcade rounded-xl p-12 border-glow text-center">
              <p className="text-muted-foreground text-sm m-0">
                World transfers will be available soon.
              </p>
            </div>
          )}
        </div>
      </main>

      <StatusBar />
    </div>
  );
}
