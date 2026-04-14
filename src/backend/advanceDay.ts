import { randomUUID } from "crypto";
import { saveService } from "@/backend/SaveService";
import { executeTransferFee } from "@/backend/FinancialService";
import type { LeagueTeam, Squad } from "@/types/playerTypes";
import type { StoredDayLog } from "@/types/dayLogTypes";
import type { TransferRecord } from "@/types/transferTypes";
import { clubSlugFromSquadId, squadIdToClubSlugMap } from "@/backend/squadIdResolve";
import { findPlayerSquad, isPlayerSquadId } from "@/Domain/clubLookup";
import {
  addOneDay,
  buildMatchEvent,
  buildMatchEventFromRecording,
  buildRestEvent,
  buildTrainingEvent,
  computeAdvanceDayMoneyDelta,
  resolvePlayerSquadId,
  resolveTrainingPolicy,
  type PlayedMatchRecording,
} from "@/Domain/advanceDay";
import { computeMatchSimulationLineups } from "@/Domain/advanceDay/matchSimulationLineups";
import { defaultRng } from "@/Domain/transfer/transferNeeds";
import { dailyMarketTick, initMarketState } from "@/Domain/transfer/marketRotation";
import { runSeasonTransition } from "@/Domain/season";
import { debugLog, logSeason, LOG_NS_SEASON } from "@/Logger";

const DATA_DIR = new URL("../Data", import.meta.url).pathname;

function withDefaultFinances(s: Squad): Squad {
  if (s.finances) return s;
  return {
    ...s,
    finances: {
      broadcasting: 0,
      commercial: 0,
      total: 0,
      wagesBudget: 0,
      transferBudget: 0,
      followers: 0,
    },
  };
}

export const advanceDayRoutes = {
  "/api/advance-day/:saveId": async (req: Request & { params: Record<string, string> }) => {
    if (req.method !== "POST") {
      return Response.json({ error: "method not allowed" }, { status: 405 });
    }

    let playedMatchOverride: PlayedMatchRecording | null = null;
    const rawBody = await req.text();
    if (rawBody) {
      let parsed: { playedMatch?: PlayedMatchRecording } | null = null;
      try {
        parsed = JSON.parse(rawBody) as { playedMatch?: PlayedMatchRecording };
      } catch {
        return Response.json({ error: "invalid JSON body" }, { status: 400 });
      }

      // If the client sent a playedMatch, it MUST be valid — never silently fall
      // back to headless simulation when the live result is present but malformed.
      if (parsed.playedMatch !== undefined) {
        const pm = parsed.playedMatch;
        const pe = pm?.playerEnergy;
        const peOk =
          pe &&
          typeof pe === "object" &&
          pm?.playerStats &&
          Object.keys(pm.playerStats).every(
            (id) => typeof (pe as Record<string, unknown>)[id] === "number",
          );
        if (
          !pm ||
          typeof pm.fixtureId !== "string" ||
          !pm.score ||
          typeof pm.score.home !== "number" ||
          typeof pm.score.away !== "number" ||
          !pm.teamStats?.home ||
          !pm.teamStats?.away ||
          !pm.playerStats ||
          !pm.playerRatings ||
          !peOk ||
          typeof pm.durationMs !== "number"
        ) {
          return Response.json(
            { error: "playedMatch payload failed validation — refusing to simulate headlessly" },
            { status: 400 },
          );
        }
        playedMatchOverride = pm;
      }
    }

    const saveId = req.params.saveId!;
    const meta = await saveService.getMeta(saveId);
    if (!meta) return Response.json({ error: "save not found" }, { status: 404 });

    const season = await saveService.getSeason(saveId);
    const calendar = season?.calendar ?? [];

    if (!meta.currentDate) {
      return Response.json({ error: "save has no currentDate" }, { status: 400 });
    }
    const currentDate = meta.currentDate;

    const todayFixtures = calendar.filter((f) => f.date === currentDate && !f.played);
    const leagueSlug = meta.leagueSlug;

    const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
    let idToClubSlug: Map<string, string> | undefined;
    let standingsForLeague: Array<{ squadId: string; slug?: string }> | undefined;
    let leagueTeams: LeagueTeam[] = [];
    if (await leagueFile.exists()) {
      const leagues = (await leagueFile.json()) as Array<{
        slug: string;
        standings: LeagueTeam[];
      }>;
      const league = leagues.find((l) => l.slug === leagueSlug);
      if (league) {
        standingsForLeague = league.standings;
        leagueTeams = league.standings;
        idToClubSlug = squadIdToClubSlugMap(league.standings);
      }
    }

    const dayEvents: StoredDayLog["events"] = [];
    const squadWrites: Array<{ league: string; club: string; squad: Squad }> = [];
    const teamsPlaying = new Set<string>();

    const tactics = await saveService.getTactics(saveId);
    const playerSquadId = resolvePlayerSquadId(standingsForLeague, idToClubSlug, meta.clubId);

    for (const fixture of todayFixtures) {
      const homeClub = clubSlugFromSquadId(fixture.home, leagueSlug, idToClubSlug);
      const awayClub = clubSlugFromSquadId(fixture.away, leagueSlug, idToClubSlug);

      const [homeSquad, awaySquad] = await Promise.all([
        saveService.getSquad(saveId, leagueSlug, homeClub),
        saveService.getSquad(saveId, leagueSlug, awayClub),
      ]);
      if (!homeSquad || !awaySquad) continue;

      const useRecording =
        playedMatchOverride &&
        playedMatchOverride.fixtureId === fixture.id &&
        playedMatchOverride.score.home >= 0 &&
        playedMatchOverride.score.away >= 0;

      if (useRecording && playedMatchOverride) {
        const { event, updatedHome, updatedAway } = buildMatchEventFromRecording(
          fixture,
          homeSquad,
          awaySquad,
          playedMatchOverride,
        );
        dayEvents.push(event);
        squadWrites.push({ league: leagueSlug, club: homeClub, squad: updatedHome });
        squadWrites.push({ league: leagueSlug, club: awayClub, squad: updatedAway });
        teamsPlaying.add(fixture.home);
        teamsPlaying.add(fixture.away);

        const calIdx = calendar.findIndex((f) => f.id === fixture.id);
        if (calIdx !== -1) {
          calendar[calIdx] = { ...calendar[calIdx]!, played: true, result: event.score };
        }
        playedMatchOverride = null;
        continue;
      }

      const sim = computeMatchSimulationLineups(fixture, homeSquad, awaySquad, playerSquadId, tactics);
      const { event, updatedHome, updatedAway } = buildMatchEvent(fixture, homeSquad, awaySquad, sim);
      dayEvents.push(event);
      squadWrites.push({ league: leagueSlug, club: homeClub, squad: updatedHome });
      squadWrites.push({ league: leagueSlug, club: awayClub, squad: updatedAway });
      teamsPlaying.add(fixture.home);
      teamsPlaying.add(fixture.away);

      const calIdx = calendar.findIndex((f) => f.id === fixture.id);
      if (calIdx !== -1) {
        calendar[calIdx] = { ...calendar[calIdx]!, played: true, result: event.score };
      }
    }

    if (playedMatchOverride) {
      return Response.json(
        { error: "playedMatch fixture does not match today's calendar or was already consumed" },
        { status: 400 },
      );
    }

    const isRestDay = (season?.restDays ?? []).includes(currentDate);

    if (standingsForLeague && idToClubSlug) {
      for (const row of standingsForLeague) {
        if (teamsPlaying.has(row.squadId)) continue;
        const club = clubSlugFromSquadId(row.squadId, leagueSlug, idToClubSlug);
        const squad = await saveService.getSquad(saveId, leagueSlug, club);
        if (squad) {
          if (isRestDay) {
            const { event, updatedSquad } = buildRestEvent(row.squadId, squad);
            dayEvents.push(event);
            squadWrites.push({ league: leagueSlug, club, squad: updatedSquad });
          } else {
            const policy = resolveTrainingPolicy(meta, club, row.squadId);
            const { event, updatedSquad } = buildTrainingEvent(row.squadId, squad, policy);
            dayEvents.push(event);
            squadWrites.push({ league: leagueSlug, club, squad: updatedSquad });
          }
        }
      }
    }

    await Promise.all(
      squadWrites.map((sw) => saveService.saveSquad(saveId, sw.league, sw.club, sw.squad)),
    );

    if (season && todayFixtures.length > 0) {
      await saveService.writeSeason(saveId, { ...season, calendar });
    }

    const dayLog: StoredDayLog = { saveId, date: currentDate, events: dayEvents };
    await saveService.writeDayLog(saveId, currentDate, dayLog);

    let workingMeta = meta;

    const allSquadsMarket = await saveService.getAllSquads(saveId);
    const rawMarket = await saveService.getMarket(saveId);
    const marketForTick = rawMarket
      ? { ...rawMarket, playerSellList: rawMarket.playerSellList ?? [] }
      : initMarketState(allSquadsMarket);

    const playerSquadForMarket = findPlayerSquad(allSquadsMarket, meta);
    const resolvedPlayerSquadId = playerSquadForMarket?.id ?? null;

    const { updatedMarket, completedTransfers } = dailyMarketTick(
      marketForTick,
      allSquadsMarket,
      currentDate,
      defaultRng,
      {
        excludePlayerSquadId: resolvedPlayerSquadId,
        playerSellList: marketForTick.playerSellList,
        playerSquad: playerSquadForMarket,
      },
    );

    for (const tx of completedTransfers) {
      const buyerResolved = await saveService.resolveSquadId(saveId, tx.buyerSquad.id);
      const sellerResolved = await saveService.resolveSquadId(saveId, tx.sellerSquad.id);
      if (!buyerResolved || !sellerResolved) continue;

      const buying = withDefaultFinances(tx.updatedBuyer);
      const selling = withDefaultFinances(tx.updatedSeller);

      const isBuyerPlayer = isPlayerSquadId(tx.buyerSquad.id, meta);
      const isSellerPlayer = isPlayerSquadId(tx.sellerSquad.id, meta);

      workingMeta = await executeTransferFee(
        saveId,
        workingMeta,
        {
          squad: buying,
          leagueSlug: buyerResolved.leagueSlug,
          clubSlug: buyerResolved.clubSlug,
          isPlayerClub: isBuyerPlayer,
        },
        {
          squad: selling,
          leagueSlug: sellerResolved.leagueSlug,
          clubSlug: sellerResolved.clubSlug,
          isPlayerClub: isSellerPlayer,
        },
        tx.fee,
      );

      const transferId = randomUUID();
      const record: TransferRecord = {
        id: transferId,
        date: currentDate,
        playerId: tx.player.id,
        playerName: tx.player.name,
        playerPosition: tx.player.positions[0] ?? "—",
        playerAge: tx.player.age,
        fromSquadId: tx.sellerSquad.id,
        fromSquadName: tx.sellerSquad.name,
        toSquadId: tx.buyerSquad.id,
        toSquadName: tx.buyerSquad.name,
        fee: tx.fee,
        direction: isBuyerPlayer ? "in" : isSellerPlayer ? "out" : "in",
        status: "accepted",
        reason: "AI transfer",
      };
      await saveService.appendTransfer(saveId, record);
      await saveService.appendDayEvent(saveId, currentDate, {
        kind: "transfer_ref",
        transferId,
      });
    }

    await saveService.saveMarket(saveId, updatedMarket);

    const dayOfWeek = new Date(currentDate + "T12:00:00").getDay();
    const isWeeklyTick = dayOfWeek === 1;
    const needsPlayerSquad =
      isWeeklyTick ||
      Boolean(
        playerSquadId && todayFixtures.some((f) => f.home === playerSquadId),
      );
    const playerSquad = needsPlayerSquad
      ? await saveService.getSquad(saveId, leagueSlug, playerSquadId ?? meta.clubId)
      : null;

    const moneyDelta = computeAdvanceDayMoneyDelta({
      currentDate,
      todayFixtures,
      playerSquadId,
      playerSquad,
    });

    const nextDate = addOneDay(currentDate);
    const baseClubMoney = (workingMeta.clubMoney ?? 0) + moneyDelta;

    let seasonEnded = false;
    let archiveYear: number | undefined;

    let metaPatch: Parameters<typeof saveService.updateMeta>[1];

    if (season && nextDate > season.end) {
      logSeason("Season end reached — evaluating rollover", {
        saveId,
        leagueSlug,
        lastDay: currentDate,
        nextCalendarDay: nextDate,
        seasonEnd: season.end,
        archivedYear: season.year,
      });
      debugLog(LOG_NS_SEASON, "leagueTeams from disk", leagueTeams.length, "squads in league filter pending");

      const allSquadsForTransition = await saveService.getAllSquads(saveId);
      const squadsInLeague = allSquadsForTransition.filter((s) => s.leagueSlug === leagueSlug);
      const teams: LeagueTeam[] =
        leagueTeams.length > 0
          ? leagueTeams
          : squadsInLeague.map((s) => ({
              squadId: s.id,
              name: s.name,
              colors: s.colors,
              slug: s.slug,
            }));
      debugLog(LOG_NS_SEASON, "transition inputs", {
        teams: teams.length,
        squadsInLeague: squadsInLeague.length,
      });

      if (teams.length === 0) {
        logSeason("Rollover skipped — no teams resolved (check leagueData / squads)", {
          saveId,
          leagueSlug,
        });
        metaPatch = { currentDate: nextDate, clubMoney: baseClubMoney };
      } else {
        const transfersAtSeasonEnd = await saveService.getTransfers(saveId);
        const playerClubSquadId = playerSquadId ?? meta.clubId;
        const transition = runSeasonTransition({
          endingSeason: season,
          leagueSlug,
          leagueTeams: teams,
          squadsInLeague,
          playerClubSquadId,
        });
        debugLog(LOG_NS_SEASON, "archive snapshot", {
          standingsRows: transition.archive.standings.length,
          title: transition.archive.titles[0] ?? null,
          playerLogKeys: Object.keys(transition.archive.playerLogs).length,
        });

        await saveService.writeSeasonArchive(saveId, transition.archive);
        await saveService.writeTransfersArchive(saveId, transition.archive.year, transfersAtSeasonEnd);
        await saveService.writeSeason(saveId, transition.newSeason);
        for (const { leagueSlug: lg, clubSlug, squad } of transition.squadsToSave) {
          await saveService.saveSquad(saveId, lg, clubSlug, squad);
        }
        await saveService.writeTransfers(saveId, []);
        metaPatch = {
          currentDate: transition.newSeason.start,
          clubMoney: baseClubMoney + transition.playerBroadcastingCredit,
        };
        seasonEnded = true;
        archiveYear = transition.archive.year;

        const champion = transition.archive.titles[0];
        logSeason("Season rollover complete", {
          saveId,
          archivedSeasonYear: transition.archive.year,
          newSeasonYear: transition.newSeason.year,
          newSeasonStart: transition.newSeason.start,
          squadsSaved: transition.squadsToSave.length,
          transfersArchived: transfersAtSeasonEnd.length,
          playerBroadcastingCredit: transition.playerBroadcastingCredit,
          championClubId: champion?.clubId,
          championCoachId: champion?.coachId ?? null,
        });
      }
    } else {
      metaPatch = { currentDate: nextDate, clubMoney: baseClubMoney };
    }

    const updatedMeta = await saveService.updateMeta(saveId, metaPatch);

    const resolved = await saveService.resolveDayLog(saveId, currentDate);
    return Response.json({
      ...(resolved ?? dayLog),
      newDate: updatedMeta.currentDate,
      ...(seasonEnded ? { seasonEnded: true as const, archiveYear } : {}),
    });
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

  "/api/saves/:saveId/day-type/:date": async (
    req: Request & { params: Record<string, string> },
  ) => {
    if (req.method !== "PATCH") {
      return Response.json({ error: "method not allowed" }, { status: 405 });
    }
    const { saveId, date } = req.params;
    const body = (await req.json()) as { type?: string };
    if (body.type !== "training" && body.type !== "rest") {
      return Response.json({ error: "type must be 'training' or 'rest'" }, { status: 400 });
    }
    const season = await saveService.getSeason(saveId!);
    if (!season) return Response.json({ error: "season not found" }, { status: 404 });

    const current = new Set(season.restDays ?? []);
    if (body.type === "rest") {
      current.add(date!);
    } else {
      current.delete(date!);
    }
    const restDays = Array.from(current).sort();
    await saveService.writeSeason(saveId!, { ...season, restDays });
    return Response.json({ restDays });
  },
};
