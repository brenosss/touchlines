export { generateCalendar } from "@/Domain/season/generateCalendar";
export { generateRestDays } from "@/Domain/season/generateRestDays";
export { parseSeasonDates } from "@/Domain/season/parseSeasonDates";
export { computeStandings } from "@/Domain/season/computeStandings";
export { runSeasonTransition } from "@/Domain/season/seasonTransition";
export type { SeasonTransitionInput, SeasonTransitionResult, SquadSaveRef } from "@/Domain/season/seasonTransition";
export type {
  Fixture,
  SeasonData,
  SeasonArchive,
  SeasonTitle,
} from "@/types/calendarTypes";
