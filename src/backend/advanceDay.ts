import { simulateMatch } from "@/GameEngine/Domain/SimulateMatch";
import { saveService } from "@/backend/SaveService";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { emptySeasonLog } from "@/types/playerTypes";
import type { Fixture } from "@/types/calendarTypes";
import type {
  StoredDayLog,
  MatchEvent,
  TrainingEvent,
  Scorer,
  MatchPlayerStats,
  PlayerDevelopmentChange,
} from "@/types/dayLogTypes";
import { applyDevelopment, type RoleDPWeights } from "@/GameEngine/PlayerDevelopment";
import rolesData from "@/Data/roles.json";
import { clubSlugFromSquadId, squadIdToClubSlugMap } from "@/backend/squadIdResolve";
import type { SaveMeta } from "@/backend/SaveService";
import type { TrainingIntensity } from "@/types/developmentTypes";
import {
  DEFAULT_MIN_ENERGY_TO_TRAIN,
  DEFAULT_TRAINING_INTENSITY,
  trainingFatigueBias,
  trainingIntensityScale,
} from "@/types/developmentTypes";

const DEFAULT_DP_WEIGHTS: RoleDPWeights = {
  shooting: 0.10, passing: 0.30, defending: 0.20, technical: 0.25, physical: 0.15,
};

function ensureSeasonLog(player: RosterPlayer): RosterPlayer {
  if (player.seasonLog) return player;
  return { ...player, seasonLog: emptySeasonLog() };
}

function addOneDay(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

// ── Match simulation ─────────────────────────────────────────────────────────

interface MatchSimResult {
  event:       MatchEvent;
  updatedHome: Squad;
  updatedAway: Squad;
}

function buildMatchEvent(
  fixture:   Fixture,
  homeSquad: Squad,
  awaySquad: Squad,
): MatchSimResult {
  const result = simulateMatch(homeSquad, awaySquad);

  // Map engine numeric IDs → real RosterPlayer IDs by name
  const nameToRosterId = new Map<string, string>();
  for (const rp of [...homeSquad.players, ...awaySquad.players]) {
    nameToRosterId.set(rp.name, rp.id);
  }
  const engineIdToRosterId = new Map<number, string>();
  for (const gp of result.players) {
    const rosterId = nameToRosterId.get(gp.name);
    if (rosterId) engineIdToRosterId.set(gp.id, rosterId);
  }

  const playerStats: Record<string, MatchPlayerStats> = {};
  for (const [id, stats] of result.playerStats) {
    const key = engineIdToRosterId.get(id) ?? String(id);
    playerStats[key] = {
      passesAttempted: stats.passesAttempted,
      passesCompleted: stats.passesCompleted,
      passesFailed:    stats.passesFailed,
      shots:           stats.shots,
      goals:           stats.goals,
      interceptions:   stats.interceptions,
      tackles:         stats.tackles,
    };
  }

  const playerRatings: Record<string, number> = {};
  for (const [id, rating] of Object.entries(result.playerRatings)) {
    const key = engineIdToRosterId.get(Number(id)) ?? id;
    playerRatings[key] = rating;
  }

  const playerNames: Record<string, string> = {};
  const playerTeams: Record<string, "home" | "away"> = {};
  for (const [engId, rosterId] of engineIdToRosterId.entries()) {
    const gp = result.players.find((p) => p.id === engId);
    if (gp) {
      playerNames[rosterId] = gp.name;
      playerTeams[rosterId] = gp.team === "A" ? "home" : "away";
    }
  }

  const scorers: Scorer[] = [];
  for (const player of result.players) {
    const goals = result.playerStats.get(player.id)?.goals ?? 0;
    if (goals > 0) {
      const rosterId = engineIdToRosterId.get(player.id) ?? String(player.id);
      scorers.push({
        playerId:   rosterId,
        playerName: player.name,
        team:       player.team === "A" ? "home" : "away",
        goals,
      });
    }
  }
  scorers.sort((a, b) => b.goals - a.goals);

  function applyMatchToSquad(squad: Squad): Squad {
    return {
      ...squad,
      players: squad.players.map((p) => {
        const pl  = ensureSeasonLog(p);
        const log = { ...pl.seasonLog! };
        const ps  = playerStats[p.id];
        const rating = playerRatings[p.id];
        if (ps) {
          log.appearances += 1;
          log.goals       += ps.goals;
          log.shots       += ps.shots;
          log.passesCompleted += ps.passesCompleted;
          log.passesAttempted += ps.passesAttempted;
          log.tackles         += ps.tackles;
          log.interceptions   += ps.interceptions;
          if (rating != null) {
            const prev = log.avgRating;
            log.avgRating = prev === 0
              ? rating
              : +((prev * (log.appearances - 1) + rating) / log.appearances).toFixed(2);
          }
          log.fitness = Math.max(0, log.fitness - +(Math.random() * 5 + 3).toFixed(1));
          log.morale  = Math.min(100, log.morale + +(Math.random() * 2).toFixed(1));
        }
        return { ...pl, seasonLog: log };
      }),
    };
  }

  function applyDevelopmentToSquad(
    squad: Squad,
  ): { updatedSquad: Squad; changes: PlayerDevelopmentChange[] } {
    const allChanges: PlayerDevelopmentChange[] = [];
    const updatedPlayers = squad.players.map((p) => {
      const roleKey   = p.positions[0] ?? "CM";
      const roleEntry = (rolesData as Record<string, { dpWeights?: RoleDPWeights }>)[roleKey];
      const weights   = roleEntry?.dpWeights ?? DEFAULT_DP_WEIGHTS;
      const rating    = playerRatings[p.id] ?? 0;
      const { updatedPlayer, levelChanges } = applyDevelopment(p, rating, weights);
      if (levelChanges) allChanges.push(levelChanges);
      return updatedPlayer;
    });
    return { updatedSquad: { ...squad, players: updatedPlayers }, changes: allChanges };
  }

  const { updatedSquad: devHome, changes: homeDevChanges } =
    applyDevelopmentToSquad(applyMatchToSquad(homeSquad));
  const { updatedSquad: devAway, changes: awayDevChanges } =
    applyDevelopmentToSquad(applyMatchToSquad(awaySquad));

  const event: MatchEvent = {
    kind:        "match",
    fixtureId:   fixture.id,
    competition: fixture.competition,
    round:       fixture.round,
    home:        fixture.home,
    away:        fixture.away,
    score:       { home: result.score.A, away: result.score.B },
    teamStats: {
      home: {
        shots:           result.teamStats.A.shots,
        passesCompleted: result.teamStats.A.passesCompleted,
        passesAttempted: result.teamStats.A.passesAttempted,
        tackles:         result.teamStats.A.tackles,
        interceptions:   result.teamStats.A.interceptions,
      },
      away: {
        shots:           result.teamStats.B.shots,
        passesCompleted: result.teamStats.B.passesCompleted,
        passesAttempted: result.teamStats.B.passesAttempted,
        tackles:         result.teamStats.B.tackles,
        interceptions:   result.teamStats.B.interceptions,
      },
    },
    playerStats,
    playerRatings,
    playerNames,
    playerTeams,
    scorers,
    developmentChanges: [...homeDevChanges, ...awayDevChanges],
    durationMs: result.durationMs,
  };

  return { event, updatedHome: devHome, updatedAway: devAway };
}

// ── Training simulation ──────────────────────────────────────────────────────

interface TrainingResult {
  event:        TrainingEvent;
  updatedSquad: Squad;
}

function resolveTrainingPolicy(meta: SaveMeta, squadClubSlug: string): {
  minEnergyToTrain: number;
  intensity: TrainingIntensity;
} {
  const userClub = squadClubSlug === meta.clubSlug;
  if (!userClub) {
    return {
      minEnergyToTrain: DEFAULT_MIN_ENERGY_TO_TRAIN,
      intensity:        DEFAULT_TRAINING_INTENSITY,
    };
  }
  return {
    minEnergyToTrain: meta.min_energy_to_train ?? DEFAULT_MIN_ENERGY_TO_TRAIN,
    intensity:        meta.training_intensity ?? DEFAULT_TRAINING_INTENSITY,
  };
}

function buildTrainingEvent(
  squadId: string,
  squad: Squad,
  policy: { minEnergyToTrain: number; intensity: TrainingIntensity },
): TrainingResult {
  const scale   = trainingIntensityScale(policy.intensity);
  const fatigue = trainingFatigueBias(policy.intensity);

  const eligible = squad.players.filter((p) => {
    const pl = ensureSeasonLog(p);
    return (pl.seasonLog?.fitness ?? 0) >= policy.minEnergyToTrain;
  });
  const trainingPool = eligible.slice(0, 11);

  const effects = trainingPool.map((p) => {
    const rawF = Math.random() * 2 - 0.5;
    const rawM = Math.random() * 2 - 0.5;
    const fitnessDelta = +((rawF * scale - fatigue * Math.random()).toFixed(1));
    const moraleDelta  = +((rawM * scale).toFixed(1));
    return {
      playerId:     String(p.id),
      name:         p.name,
      fitnessDelta,
      moraleDelta,
    };
  });

  const effectMap = new Map(effects.map((e) => [e.playerId, e]));

  const updatedSquad: Squad = {
    ...squad,
    players: squad.players.map((p) => {
      const pl  = ensureSeasonLog(p);
      const log = { ...pl.seasonLog! };
      const eff = effectMap.get(String(p.id));
      if (eff) {
        log.trainingSessions += 1;
        log.fitness = Math.min(100, Math.max(0, +(log.fitness + eff.fitnessDelta).toFixed(1)));
        log.morale  = Math.min(100, Math.max(0, +(log.morale  + eff.moraleDelta).toFixed(1)));
      }
      return { ...pl, seasonLog: log };
    }),
  };

  return { event: { kind: "training", squadId, effects }, updatedSquad };
}

// ── Routes ───────────────────────────────────────────────────────────────────

export const advanceDayRoutes = {
  "/api/advance-day/:saveId": async (req: Request & { params: Record<string, string> }) => {
    if (req.method !== "POST") {
      return Response.json({ error: "method not allowed" }, { status: 405 });
    }

    const saveId = req.params.saveId!;
    const meta   = await saveService.getMeta(saveId);
    if (!meta) return Response.json({ error: "save not found" }, { status: 404 });

    const season = await saveService.getSeason(saveId);
    const calendar = season?.calendar ?? [];

    if (!meta.currentDate) {
      return Response.json({ error: "save has no currentDate" }, { status: 400 });
    }
    const currentDate = meta.currentDate;

    const todayFixtures = calendar.filter((f) => f.date === currentDate && !f.played);
    const leagueSlug    = meta.leagueSlug;

    const DATA_DIR = new URL("../Data", import.meta.url).pathname;
    const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
    let idToClubSlug: Map<string, string> | undefined;
    let standingsForLeague: Array<{ squadId: string; slug?: string }> | undefined;
    if (await leagueFile.exists()) {
      const leagues = (await leagueFile.json()) as Array<{
        slug: string;
        standings: Array<{ squadId: string; slug?: string }>;
      }>;
      const league = leagues.find((l) => l.slug === leagueSlug);
      if (league) {
        standingsForLeague = league.standings;
        idToClubSlug = squadIdToClubSlugMap(league.standings);
      }
    }

    const dayEvents: StoredDayLog["events"] = [];
    const squadWrites: Array<{ league: string; club: string; squad: Squad }> = [];
    const teamsPlaying = new Set<string>();

    // ── Simulate all fixtures for today ────────────────────────────────────
    for (const fixture of todayFixtures) {
      const homeClub = clubSlugFromSquadId(fixture.home, leagueSlug, idToClubSlug);
      const awayClub = clubSlugFromSquadId(fixture.away, leagueSlug, idToClubSlug);

      const [homeSquad, awaySquad] = await Promise.all([
        saveService.getSquad(saveId, leagueSlug, homeClub),
        saveService.getSquad(saveId, leagueSlug, awayClub),
      ]);
      if (!homeSquad || !awaySquad) continue;

      const { event, updatedHome, updatedAway } = buildMatchEvent(fixture, homeSquad, awaySquad);
      dayEvents.push(event);
      squadWrites.push({ league: leagueSlug, club: homeClub, squad: updatedHome });
      squadWrites.push({ league: leagueSlug, club: awayClub, squad: updatedAway });
      teamsPlaying.add(fixture.home);
      teamsPlaying.add(fixture.away);

      // Mark fixture as played in-memory calendar
      const calIdx = calendar.findIndex((f) => f.id === fixture.id);
      if (calIdx !== -1) {
        calendar[calIdx] = { ...calendar[calIdx]!, played: true, result: event.score };
      }
    }

    // ── Training for teams not playing ────────────────────────────────────
    if (standingsForLeague && idToClubSlug) {
      for (const row of standingsForLeague) {
        if (teamsPlaying.has(row.squadId)) continue;
        const club  = clubSlugFromSquadId(row.squadId, leagueSlug, idToClubSlug);
        const squad = await saveService.getSquad(saveId, leagueSlug, club);
        if (squad) {
          const policy = resolveTrainingPolicy(meta, club);
          const { event, updatedSquad } = buildTrainingEvent(row.squadId, squad, policy);
          dayEvents.push(event);
          squadWrites.push({ league: leagueSlug, club, squad: updatedSquad });
        }
      }
    }

    // ── Persist updated squads ─────────────────────────────────────────────
    await Promise.all(
      squadWrites.map((sw) => saveService.saveSquad(saveId, sw.league, sw.club, sw.squad)),
    );

    // ── Persist updated season (calendar with played flags) ────────────────
    if (season && todayFixtures.length > 0) {
      await saveService.writeSeason(saveId, { ...season, calendar });
    }

    // ── Build & persist day log ────────────────────────────────────────────
    const dayLog: StoredDayLog = { saveId, date: currentDate, events: dayEvents };
    await saveService.writeDayLog(saveId, currentDate, dayLog);

    // ── Advance date in save meta ──────────────────────────────────────────
    const nextDate  = addOneDay(currentDate);
    const updatedMeta = await saveService.updateMeta(saveId, { currentDate: nextDate });

    // Return the resolved day log (TransferRefs expanded) + new date
    const resolved = await saveService.resolveDayLog(saveId, currentDate);
    return Response.json({ ...(resolved ?? dayLog), newDate: updatedMeta.currentDate });
  },

  "/api/saves/:saveId/days/:date": async (
    req: Request & { params: Record<string, string> },
  ) => {
    if (req.method !== "GET") {
      return Response.json({ error: "method not allowed" }, { status: 405 });
    }
    const { saveId, date } = req.params;
    const resolved = await saveService.resolveDayLog(saveId!, date!);
    if (!resolved) return Response.json({ error: "day log not found" }, { status: 404 });
    return Response.json(resolved);
  },
};
