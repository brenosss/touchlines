import { useState, useEffect, useCallback } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { ClubSidebar } from "@/GameInterface/Dashboard/ClubSidebar";
import { SquadTable } from "@/GameInterface/Dashboard/SquadTable";
import { WeekCalendar } from "@/GameInterface/Dashboard/WeekCalendar";
import { DaySummaryModal } from "@/GameInterface/Components/DaySummaryModal";
import { updateSessionCurrentDate } from "@/GameInterface/gameSession";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { useKeybinds } from "@/GameInterface/useKeybinds";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { DayLog } from "@/types/dayLogTypes";
import type { LeagueData } from "@/types/playerTypes";

export function DashboardScreen() {
  const { session, squad, fixtures, loading: saveLoading, refresh, currentDate: dateFromSave } =
    useGameSave();

  const [currentDate, setCurrentDate] = useState("");
  const [selectedPlayer, setSelectedPlayer] = useState<DisplayPlayer | null>(null);
  const [dayLog, setDayLog] = useState<(DayLog & { newDate: string }) | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [leagues, setLeagues] = useState<LeagueData[]>([]);

  useEffect(() => {
    if (dateFromSave) setCurrentDate(dateFromSave);
  }, [dateFromSave]);

  useEffect(() => {
    if (!saveLoading && !session) {
      window.location.href = "/new-game";
    }
  }, [saveLoading, session]);

  useEffect(() => {
    void fetch("/api/leagues")
      .then((r) => (r.ok ? r.json() : []))
      .then((data: LeagueData[]) => setLeagues(Array.isArray(data) ? data : []))
      .catch(() => setLeagues([]));
  }, []);

  const handleDismissModal = useCallback(() => {
    if (dayLog?.newDate) {
      setCurrentDate(dayLog.newDate);
      updateSessionCurrentDate(dayLog.newDate);
    }
    setDayLog(null);
    void refresh();
  }, [dayLog, refresh]);

  const handleAdvanceDay = useCallback(async () => {
    if (!session || advancing) return;

    const mySquadId = squad?.id ?? `${session.leagueSlug}_${session.clubSlug}`;
    const todayFixture = fixtures.find(
      (f) =>
        f.date === currentDate &&
        (f.home === mySquadId || f.away === mySquadId) &&
        !f.played,
    );
    if (todayFixture) {
      window.location.href = "/match-preview";
      return;
    }

    setAdvancing(true);
    try {
      const res = await fetch(`/api/advance-day/${session.saveId}`, { method: "POST" });
      if (!res.ok) throw new Error("Failed to advance day");
      const log = (await res.json()) as DayLog & { newDate: string };
      setDayLog(log);
    } catch {
      // silently fail for now
    } finally {
      setAdvancing(false);
    }
  }, [session, squad?.id, advancing, fixtures, currentDate]);

  useKeybinds("dashboard", { advanceDay: handleAdvanceDay });

  if (saveLoading || !session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading dashboard...</p>
      </div>
    );
  }

  const mySquadId = squad?.id ?? `${session.leagueSlug}_${session.clubSlug}`;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <TopNavigation
        onAdvanceDay={handleAdvanceDay}
        advancing={advancing}
        currentDate={currentDate}
      />

      <div className="flex-1 flex overflow-hidden">
        <ClubSidebar
          session={session}
          squad={squad}
          selectedPlayer={selectedPlayer}
          fixtures={fixtures}
          currentDate={currentDate}
          mySquadId={mySquadId}
          leagues={leagues}
        />

        <main className="flex-1 flex flex-col p-4 gap-4 overflow-auto">
          <SquadTable
            squad={squad}
            selectedId={selectedPlayer?.id ?? ""}
            onSelectPlayer={setSelectedPlayer}
          />
        </main>

        <aside className="w-64 p-4 border-l border-border bg-sidebar shrink-0 overflow-y-auto">
          <WeekCalendar
            fixtures={fixtures}
            mySquadId={mySquadId}
            currentDate={currentDate}
            leagues={leagues}
          />
        </aside>
      </div>

      <StatusBar />

      {dayLog && (
        <DaySummaryModal
          dayLog={dayLog}
          onDismiss={handleDismissModal}
          mySquadId={mySquadId}
          leagues={leagues}
        />
      )}
    </div>
  );
}
