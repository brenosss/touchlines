import { useState, useMemo } from "react";
import { Trophy, Dumbbell, ChevronLeft, ChevronRight } from "lucide-react";
import type { Fixture } from "@/types/calendarTypes";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"] as const;

function getMondayOf(dateStr: string): Date {
  // Use noon to avoid DST edge cases
  const d = new Date(dateStr + "T12:00:00");
  const dow = d.getDay(); // 0=Sun … 6=Sat
  d.setDate(d.getDate() - (dow === 0 ? 6 : dow - 1));
  return d;
}

function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function squadIdToName(squadId: string, leagueSlug: string): string {
  const clubSlug = squadId.startsWith(leagueSlug + "_")
    ? squadId.slice(leagueSlug.length + 1)
    : squadId;
  return clubSlug
    .split("_")
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

interface Props {
  fixtures:    Fixture[];
  mySquadId:   string;
  currentDate: string;
  leagueSlug:  string;
}

export function WeekCalendar({ fixtures, mySquadId, currentDate, leagueSlug }: Props) {
  const [weekOffset, setWeekOffset] = useState(0);

  const weekDays = useMemo(() => {
    if (!currentDate) return [];
    const monday = getMondayOf(currentDate);
    monday.setDate(monday.getDate() + weekOffset * 7);

    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i);
      const dateStr = toDateStr(d);

      const myFixture = fixtures.find(
        f => f.date === dateStr && (f.home === mySquadId || f.away === mySquadId),
      );

      const events: { type: string; label: string }[] = [];
      if (myFixture) {
        const isHome = myFixture.home === mySquadId;
        const opponentId = isHome ? myFixture.away : myFixture.home;
        const opponentName = squadIdToName(opponentId, leagueSlug);
        const prefix = isHome ? "vs" : "@";
        events.push({ type: "match", label: `${prefix} ${opponentName}` });
      } else {
        events.push({ type: "training", label: "Training" });
      }

      return {
        day:      DAY_NAMES[i]!,
        date:     d.getDate(),
        month:    MONTH_NAMES[d.getMonth()]!,
        dateStr,
        isToday:  dateStr === currentDate,
        events,
      };
    });
  }, [fixtures, mySquadId, currentDate, leagueSlug, weekOffset]);

  if (!currentDate || weekDays.length === 0) return null;

  const first = weekDays[0]!;
  const last  = weekDays[6]!;
  const weekLabel = `${first.date} ${first.month} – ${last.date} ${last.month}`;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-1">
        <h3 className="text-sm font-black text-foreground font-display uppercase tracking-wider m-0">
          Week Schedule
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setWeekOffset(w => w - 1)}
            className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border cursor-pointer bg-transparent"
          >
            <ChevronLeft className="w-4 h-4 text-muted-foreground" />
          </button>
          <button
            onClick={() => setWeekOffset(w => w + 1)}
            className="p-1.5 rounded-lg hover:bg-muted/50 transition-colors border border-transparent hover:border-border cursor-pointer bg-transparent"
          >
            <ChevronRight className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>
      </div>

      <p className="text-[10px] text-muted-foreground mb-3">{weekLabel}</p>

      <div className="flex-1 flex flex-col gap-2 overflow-y-auto">
        {weekDays.map((day) => (
          <div
            key={day.dateStr}
            className={`rounded-xl border p-3 transition-all ${
              day.isToday
                ? "border-primary/50 bg-primary/10 glow-primary-sm"
                : "border-border bg-card/30 hover:bg-card/50"
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-bold uppercase tracking-wider ${day.isToday ? "text-primary" : "text-muted-foreground"}`}>
                  {day.day}
                </span>
                <span className={`text-xl font-black font-display ${day.isToday ? "text-primary glow-text" : "text-foreground"}`}>
                  {day.date}
                </span>
              </div>
              {day.isToday && (
                <span className="text-[10px] font-black text-primary-foreground bg-primary px-2 py-0.5 rounded-md uppercase tracking-wider">
                  Today
                </span>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              {day.events.map((event, idx) => {
                const Icon = event.type === "match" ? Trophy : Dumbbell;
                const colors = event.type === "match"
                  ? "bg-primary/20 text-primary border-primary/40"
                  : "bg-muted/50 text-muted-foreground border-border";
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-[11px] font-semibold ${colors}`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{event.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-4 border-t border-border">
        <div className="grid grid-cols-2 gap-2 text-[10px]">
          <div className="flex items-center gap-2">
            <Trophy className="w-3 h-3 text-primary" />
            <span className="text-muted-foreground font-medium">Match</span>
          </div>
          <div className="flex items-center gap-2">
            <Dumbbell className="w-3 h-3 text-muted-foreground" />
            <span className="text-muted-foreground font-medium">Training</span>
          </div>
        </div>
      </div>
    </div>
  );
}
