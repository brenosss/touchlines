import { useEffect, useState, type ReactNode } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { DaySummaryModal } from "@/GameInterface/Components/DaySummaryModal";
import { useAdvanceDay } from "@/GameInterface/useAdvanceDay";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import type { LeagueData } from "@/types/playerTypes";

export function Layout({ children }: { children: ReactNode }) {
  const { session, squad } = useGameSave();
  const { handleAdvanceDay, advancing, dayLog, dismissDayLog } = useAdvanceDay();
  const [leagues, setLeagues] = useState<LeagueData[]>([]);

  useEffect(() => {
    void fetch("/api/leagues")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: LeagueData[]) => setLeagues(Array.isArray(data) ? data : []))
      .catch(() => setLeagues([]));
  }, []);

  const mySquadId = squad?.id ?? (session ? `${session.leagueSlug}_${session.clubSlug}` : "");

  return (
    <div className="h-screen overflow-hidden bg-background">
      <TopNavigation
        onAdvanceDay={handleAdvanceDay}
        advancing={advancing}
        leagues={leagues}
      />

      <main className="h-full pt-16 pb-14 overflow-y-auto flex flex-col">
        {children}
      </main>

      <StatusBar />

      {dayLog && (
        <DaySummaryModal
          dayLog={dayLog}
          onDismiss={dismissDayLog}
          mySquadId={mySquadId}
          leagues={leagues}
        />
      )}
    </div>
  );
}
