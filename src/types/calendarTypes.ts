import type { PlayerSeasonLog, StandingRow } from "@/types/playerTypes";

export interface Fixture {
  id:          string;          // e.g. "fix_0001"
  date:        string;
  competition: string;
  round:       number;
  home:        string;          // squadId
  away:        string;          // squadId
  played:      boolean;
  result:      { home: number; away: number } | null;
}

export interface SeasonData {
  year:     number;
  start:    string;
  end:      string;
  calendar: Fixture[];
  /**
   * ISO dates that are rest days (recovery, no training).
   * Pre-seeded with the day before and after each match date.
   * Players can toggle future non-game days between "training" and "rest".
   */
  restDays?: string[];
}

export interface SeasonTitle {
  competition: string;
  clubId:      string;
  clubName:    string;
  /** Primary key when present in squad data. Always persist when available. */
  coachId:     number | null;
  /** Display / fallback from squad.coach.name */
  coachName:   string;
}

/** Snapshot of a completed season (archived under saves/{id}/seasons/{year}/). */
export interface SeasonArchive {
  year:       number;
  start:      string;
  end:        string;
  calendar:   Fixture[];
  standings:  StandingRow[];
  titles:     SeasonTitle[];
  /** Every player's season log at season end, keyed by player id. */
  playerLogs: Record<string, PlayerSeasonLog>;
}
