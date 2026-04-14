import type { SeasonArchive, SeasonData, SeasonTitle } from "@/types/calendarTypes";
import type { LeagueTeam, PlayerSeasonLog, Squad } from "@/types/playerTypes";
import { emptyDevelopmentProgress, emptySeasonLog } from "@/types/playerTypes";
import { computeStandings } from "@/Domain/season/computeStandings";
import { generateCalendar } from "@/Domain/season/generateCalendar";
import { generateRestDays } from "@/Domain/season/generateRestDays";

export interface SeasonTransitionInput {
  endingSeason: SeasonData;
  leagueSlug: string;
  leagueTeams: LeagueTeam[];
  squadsInLeague: Squad[];
  playerClubSquadId: string;
}

export interface SquadSaveRef {
  leagueSlug: string;
  clubSlug:   string;
  squad:      Squad;
}

export interface SeasonTransitionResult {
  archive: SeasonArchive;
  newSeason: SeasonData;
  /** Squads to write after transition (same league as input). */
  squadsToSave: SquadSaveRef[];
  /** Credit to SaveMeta.clubMoney for the human club (annual broadcasting). */
  playerBroadcastingCredit: number;
}

function clubFileSlug(s: Squad): string {
  return s.slug ?? s.id;
}

function snapshotPlayerLogs(squads: Squad[]): Record<string, PlayerSeasonLog> {
  const out: Record<string, PlayerSeasonLog> = {};
  for (const squad of squads) {
    for (const p of squad.players) {
      const log = p.seasonLog ?? emptySeasonLog();
      out[p.id] = { ...log };
    }
  }
  return out;
}

function buildLeagueTitle(
  leagueSlug: string,
  champion: LeagueTeam | undefined,
  championSquad: Squad | undefined,
): SeasonTitle[] {
  if (!champion) return [];
  const coach = championSquad?.coach;
  return [
    {
      competition: leagueSlug,
      clubId: champion.squadId,
      clubName: champion.name,
      coachId: coach?.id ?? null,
      coachName: coach?.name ?? "",
    },
  ];
}

function resetSquadForNewSeason(squad: Squad, isPlayerClub: boolean): { squad: Squad; playerBroadcasting: number } {
  const broadcasting = squad.finances?.broadcasting ?? 0;
  const players = squad.players.map((p) => ({
    ...p,
    age: p.age + 1,
    seasonLog: emptySeasonLog(),
    progress: emptyDevelopmentProgress(),
  }));

  if (isPlayerClub) {
    return {
      squad: { ...squad, players },
      playerBroadcasting: broadcasting,
    };
  }

  const baseFin = squad.finances ?? {
    broadcasting: 0,
    commercial: 0,
    total: 0,
    wagesBudget: 0,
    transferBudget: 0,
    followers: 0,
  };
  const finances = {
    ...baseFin,
    transferBudget: baseFin.transferBudget + broadcasting,
  };

  return {
    squad: { ...squad, players, finances },
    playerBroadcasting: 0,
  };
}

/**
 * Pure season rollover: archive ending season, compute champion, reset rosters, build next calendar.
 */
export function runSeasonTransition(input: SeasonTransitionInput): SeasonTransitionResult {
  const { endingSeason, leagueSlug, leagueTeams, squadsInLeague, playerClubSquadId } = input;

  const standings = computeStandings(leagueTeams, endingSeason.calendar, leagueSlug);
  const championRow = standings[0];
  const championSquad = squadsInLeague.find((s) => s.id === championRow?.squadId);

  const archive: SeasonArchive = {
    year: endingSeason.year,
    start: endingSeason.start,
    end: endingSeason.end,
    calendar: endingSeason.calendar,
    standings,
    titles: buildLeagueTitle(leagueSlug, championRow, championSquad),
    playerLogs: snapshotPlayerLogs(squadsInLeague),
  };

  const nextYear = endingSeason.year + 1;
  const start = `${nextYear}-08-15`;
  const end = `${nextYear + 1}-05-20`;
  const teamIds = leagueTeams.map((t) => t.squadId);
  const calendar = generateCalendar(leagueSlug, teamIds, start, end);
  const newSeason: SeasonData = {
    year: nextYear,
    start,
    end,
    calendar,
    restDays: generateRestDays(calendar),
  };

  let playerBroadcastingCredit = 0;
  const squadsToSave: SquadSaveRef[] = [];

  for (const s of squadsInLeague) {
    const isPlayer = s.id === playerClubSquadId;
    const { squad: updated, playerBroadcasting } = resetSquadForNewSeason(s, isPlayer);
    playerBroadcastingCredit += playerBroadcasting;
    squadsToSave.push({
      leagueSlug,
      clubSlug: clubFileSlug(s),
      squad: updated,
    });
  }

  return {
    archive,
    newSeason,
    squadsToSave,
    playerBroadcastingCredit,
  };
}
