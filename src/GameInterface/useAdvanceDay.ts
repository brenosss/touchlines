import { useState, useCallback, useEffect } from "react";
import { useGameSave } from "@/GameInterface/GameSaveProvider";
import { updateSessionCurrentDate } from "@/GameInterface/gameSession";
import { useKeybinds } from "@/GameInterface/useKeybinds";
import type { DayLog } from "@/types/dayLogTypes";

export function useAdvanceDay() {
  const { session, squad, fixtures, currentDate: dateFromSave, refresh } = useGameSave();

  const [currentDate, setCurrentDate] = useState("");
  const [advancing, setAdvancing] = useState(false);
  const [dayLog, setDayLog] = useState<(DayLog & { newDate: string }) | null>(null);

  useEffect(() => {
    if (dateFromSave) setCurrentDate(dateFromSave);
  }, [dateFromSave]);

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

  const dismissDayLog = useCallback(() => {
    if (dayLog?.newDate) {
      setCurrentDate(dayLog.newDate);
      updateSessionCurrentDate(dayLog.newDate);
    }
    setDayLog(null);
    void refresh();
  }, [dayLog, refresh]);

  useKeybinds("dashboard", { advanceDay: handleAdvanceDay });

  return { handleAdvanceDay, advancing, dayLog, dismissDayLog, currentDate };
}
