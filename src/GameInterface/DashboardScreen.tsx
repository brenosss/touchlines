import { useState, useEffect, useCallback } from "react";
import { TopNavigation } from "@/GameInterface/Components/TopNavigation";
import { StatusBar } from "@/GameInterface/Components/StatusBar";
import { ClubSidebar } from "@/GameInterface/Dashboard/ClubSidebar";
import { SquadTable } from "@/GameInterface/Dashboard/SquadTable";
import { WeekCalendar } from "@/GameInterface/Dashboard/WeekCalendar";
import { DaySummaryModal } from "@/GameInterface/Components/DaySummaryModal";
import { loadSession, updateSessionCurrentDate } from "@/GameInterface/gameSession";
import { useKeybinds } from "@/GameInterface/useKeybinds";
import type { GameSession } from "@/GameInterface/gameSession";
import type { Squad } from "@/types/playerTypes";
import type { Fixture } from "@/types/calendarTypes";
import type { DisplayPlayer } from "@/GameInterface/playerHelpers";
import type { DayLog } from "@/types/dayLogTypes";

export function DashboardScreen() {
  const [session, setSession] = useState<GameSession | null>(null);
  const [squad, setSquad] = useState<Squad | null>(null);
  const [fixtures, setFixtures] = useState<Fixture[]>([]);
  const [currentDate, setCurrentDate] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState<DisplayPlayer | null>(null);
  const [dayLog, setDayLog] = useState<(DayLog & { newDate: string }) | null>(null);
  const [advancing, setAdvancing] = useState(false);

  const refreshSave = useCallback((s: GameSession) => {
    fetch(`/api/saves/${s.saveId}`)
      .then((r) => r.json())
      .then((save: { season?: { calendar: Fixture[] }; currentDate?: string }) => {
        setFixtures(save.season?.calendar ?? []);
        const nextDate = save.currentDate ?? save.season?.calendar[0]?.date ?? "";
        setCurrentDate(nextDate);
        if (nextDate) updateSessionCurrentDate(nextDate);
      });

    fetch(`/api/saves/${s.saveId}/squad/${s.leagueSlug}/${s.clubSlug}`)
      .then((r) => r.json() as Promise<Squad>)
      .then((data) => setSquad(data));
  }, []);

  useEffect(() => {
    const s = loadSession();
    if (!s) {
      window.location.href = "/new-game";
      return;
    }
    setSession(s);

    const squadFetch = fetch(`/api/saves/${s.saveId}/squad/${s.leagueSlug}/${s.clubSlug}`)
      .then((r) => r.json() as Promise<Squad>)
      .then((data) => setSquad(data));

    const saveFetch = fetch(`/api/saves/${s.saveId}`)
      .then((r) => r.json())
      .then((save: { season?: { calendar: Fixture[] }; currentDate?: string }) => {
        setFixtures(save.season?.calendar ?? []);
        const nextDate = save.currentDate ?? save.season?.calendar[0]?.date ?? "";
        setCurrentDate(nextDate);
        if (nextDate) updateSessionCurrentDate(nextDate);
      });

    Promise.all([squadFetch, saveFetch]).finally(() => setLoading(false));
  }, [refreshSave]);

  const handleAdvanceDay = useCallback(async () => {
    if (!session || advancing) return;

    // If today has an unplayed fixture for our team, show the match preview first
    const mySquadId = `${session.leagueSlug}_${session.clubSlug}`;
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
  }, [session, advancing, fixtures, currentDate]);

  useKeybinds("dashboard", { advanceDay: handleAdvanceDay });

  const handleDismissModal = useCallback(() => {
    if (dayLog?.newDate) {
      setCurrentDate(dayLog.newDate);
      updateSessionCurrentDate(dayLog.newDate);
    }
    setDayLog(null);
    if (session) refreshSave(session);
  }, [dayLog, session, refreshSave]);

  if (loading || !session) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-muted-foreground text-sm">Loading dashboard...</p>
      </div>
    );
  }

  const mySquadId = `${session.leagueSlug}_${session.clubSlug}`;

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
          leagueSlug={session.leagueSlug}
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
            leagueSlug={session.leagueSlug}
          />
        </aside>
      </div>

      <StatusBar />

      {dayLog && (
        <DaySummaryModal
          dayLog={dayLog}
          onDismiss={handleDismissModal}
          leagueSlug={session.leagueSlug}
          mySquadId={mySquadId}
        />
      )}
    </div>
  );
}
