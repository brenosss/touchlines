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
}
