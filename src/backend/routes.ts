import { saveRoutes } from "@/backend/saves";
import { advanceDayRoutes } from "@/backend/advanceDay";
import { transferRoutes } from "@/backend/transfers";
import { inboxRoutes } from "@/backend/inbox";
import { saveService } from "@/backend/SaveService";
import type { SaveMeta } from "@/backend/SaveService";
import { readdir } from "fs/promises";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { emptySeasonLog } from "@/types/playerTypes";
import type { Formation } from "@/GameEngine/types";
import { simulateMatch } from "@/GameEngine/Domain/SimulateMatch";
import { DEFAULT_TACTICAL_STYLE } from "@/types/tacticsTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import type { Fixture } from "@/types/calendarTypes";
import { clubSlugFromSquadId, squadIdToClubSlugMap } from "@/backend/squadIdResolve";

const DATA_DIR       = new URL("../Data",            import.meta.url).pathname;
const FORMATIONS_DIR = new URL("../Data/formations", import.meta.url).pathname;

export const apiRoutes = {
  ...saveRoutes,
  ...advanceDayRoutes,
  ...transferRoutes,
  ...inboxRoutes,

  "/api/logos/:league/:club": async (req: Request & { params: Record<string, string> }) => {
    const { league } = req.params;
    let club = req.params.club;
    // Resolve numeric team IDs (e.g. "157") to slug (e.g. "bayern_munchen") via leagueData.json
    if (/^\d+$/.test(club)) {
      const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
      if (await leagueFile.exists()) {
        const leagues = (await leagueFile.json()) as Array<{ slug: string; standings?: Array<{ squadId: string; slug?: string }> }>;
        const leagueEntry = leagues.find(l => l.slug === league);
        const row = leagueEntry?.standings?.find(s => s.squadId === club);
        if (row?.slug) club = row.slug;
      }
    }

    const svg = Bun.file(`${DATA_DIR}/logos/${league}/${club}.svg`);
    if (await svg.exists())
      return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" } });
    const png = Bun.file(`${DATA_DIR}/logos/${league}/${club}.png`);
    if (await png.exists())
      return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });

    return new Response("not found", { status: 404 });
  },

  "/api/formations": async () => {
    const glob = new Bun.Glob("*.json");
    const list: { id: string }[] = [];
    for await (const path of glob.scan(FORMATIONS_DIR)) {
      const file = Bun.file(`${FORMATIONS_DIR}/${path}`);
      const data = (await file.json()) as { id: string };
      if (data.id) list.push({ id: data.id });
    }
    list.sort((a, b) => a.id.localeCompare(b.id));
    return Response.json(list);
  },

  "/api/formations/:id": async (req: Request & { params: Record<string, string> }) => {
    const { id } = req.params;
    const file = Bun.file(`${FORMATIONS_DIR}/${id}.json`);
    if (!(await file.exists()))
      return Response.json({ error: "formation not found" }, { status: 404 });
    return new Response(file, { headers: { "content-type": "application/json" } });
  },

  "/api/leagues": async () => {
    const file = Bun.file(`${DATA_DIR}/leagueData.json`);
    if (!(await file.exists()))
      return new Response("[]", { headers: { "content-type": "application/json" } });
    return new Response(file, { headers: { "content-type": "application/json" } });
  },

  "/api/squad/:league/:club": async () => {
    return Response.json({ error: "use /api/saves/:saveId/squad/:league/:club" }, { status: 410 });
  },

  "/api/saves/:saveId/squad/:league/:club": async (
    req: Request & { params: Record<string, string> },
  ) => {
    const { saveId, league, club } = req.params;
    if (req.method === "PUT") {
      const squad = await saveService.getSquad(saveId!, league!, club!);
      if (!squad) return Response.json({ error: "save squad not found" }, { status: 404 });
      const body = await req.json() as { finances?: Partial<import("@/types/playerTypes").ClubFinances> };
      if (body.finances) {
        squad.finances = { ...squad.finances, ...body.finances } as import("@/types/playerTypes").ClubFinances;
      }
      await saveService.saveSquad(saveId!, league!, club!, squad);
      return Response.json(squad);
    }
    const squad = await saveService.getSquad(saveId!, league!, club!);
    if (!squad) return Response.json({ error: "save squad not found" }, { status: 404 });
    return Response.json(squad);
  },

  "/api/saves/:saveId/all-squads/:league": async (
    req: Request & { params: Record<string, string> },
  ) => {
    const { saveId, league } = req.params;
    const squads = await saveService.getSquadsInLeague(saveId!, league!);
    if (squads.length === 0)
      return Response.json({ error: "save squads not found" }, { status: 404 });
    return Response.json(squads);
  },

  "/api/saves/:saveId/all-squads": async (
    req: Request & { params: Record<string, string> },
  ) => {
    const { saveId } = req.params;
    const squads = await saveService.getAllSquads(saveId!);
    if (squads.length === 0)
      return Response.json({ error: "save squads not found" }, { status: 404 });
    return Response.json(squads);
  },

  "/api/saves/:saveId/import-squads": async (
    req: Request & { params: Record<string, string> },
  ) => {
    if (req.method !== "POST")
      return Response.json({ error: "method not allowed" }, { status: 405 });

    const saveId        = req.params.saveId!;
    const squadsRootSrc = `${DATA_DIR}/squads`;
    const leagues = (await readdir(squadsRootSrc, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    const squadGlob = new Bun.Glob("*.json");
    let copied = 0;

    for (const league of leagues) {
      const srcDir = `${squadsRootSrc}/${league}`;
      for await (const p of squadGlob.scan(srcDir)) {
        const clubSlug = p.replace(".json", "");
        if (await saveService.squadExists(saveId, league, clubSlug)) continue;

        const raw   = (await Bun.file(`${srcDir}/${p}`).json()) as Squad;
        const squad: Squad = {
          ...raw,
          players: raw.players.map((pl) => ({
            ...pl,
            seasonLog: pl.seasonLog ?? emptySeasonLog(),
          })),
        };
        await saveService.saveSquad(saveId, league, clubSlug, squad);
        copied++;
      }
    }

    return Response.json({ ok: true, copied });
  },

  /**
   * Returns everything the match screen needs to start a live game.
   * With `?saveId=…`, the opponent is the club from today’s **calendar fixture** (same as match preview),
   * not an arbitrary standings row. The user's club must have tactics on disk with a full 11-player lineup
   * and a valid formation file — otherwise 400/404. Without `saveId`, falls back to the latest save
   * and may synthesize tactics defaults (legacy).
   */
  "/api/match-setup": async (req: Request) => {
    const url = new URL(req.url);
    const saveIdParam = url.searchParams.get("saveId");
    const saves = await saveService.listSaves();
    let save: SaveMeta | null = null;
    if (saveIdParam) {
      save = await saveService.getMeta(saveIdParam);
      if (!save) return Response.json({ error: "save not found" }, { status: 404 });
    } else {
      save = saves[0] ?? null;
      if (!save) return Response.json({ error: "no save found" }, { status: 404 });
    }

    const mySquad = await saveService.getSquad(save.id, save.leagueSlug, save.clubId);
    if (!mySquad) return Response.json({ error: "squad not found" }, { status: 404 });

    const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
    const leagues    = (await leagueFile.json()) as Array<{
      slug: string;
      standings: Array<{ squadId: string; slug?: string }>;
    }>;
    const league    = leagues.find((l) => l.slug === save.leagueSlug);
    const myInternalId = mySquad.id;
    const idToClubSlug = league ? squadIdToClubSlugMap(league.standings) : undefined;

    let opponentSquad: Squad | null = null;
    let matchFixture: Fixture | null = null;

    if (saveIdParam) {
      const currentDate = save.currentDate ?? "";
      if (!currentDate) {
        return Response.json({ error: "save has no currentDate" }, { status: 400 });
      }
      // Try per-league round files first (new format), then fall back to season.json
      let todayFixture: Fixture | undefined;
      const todayFixturesNew = await saveService.getFixturesForDate(save.id, currentDate);
      todayFixture = todayFixturesNew.find(
        (f) =>
          f.competition === save.leagueSlug &&
          (f.home === myInternalId || f.away === myInternalId) &&
          !f.played,
      );
      if (!todayFixture) {
        const season = await saveService.getSeason(save.id);
        const calendar = season?.calendar ?? [];
        todayFixture = calendar.find(
          (f) =>
            f.date === currentDate &&
            (f.home === myInternalId || f.away === myInternalId) &&
            !f.played,
        );
      }
      if (!todayFixture) {
        return Response.json(
          { error: "no unplayed match for your club on the current date" },
          { status: 400 },
        );
      }
      const oppId = todayFixture.home === myInternalId ? todayFixture.away : todayFixture.home;
      const oppSlug = clubSlugFromSquadId(oppId, save.leagueSlug, idToClubSlug);
      if (!oppSlug) {
        return Response.json({ error: "could not resolve opponent club" }, { status: 400 });
      }
      opponentSquad = await saveService.getSquad(save.id, save.leagueSlug, oppSlug);
      if (!opponentSquad) {
        return Response.json({ error: "opponent squad not found" }, { status: 404 });
      }
      matchFixture = todayFixture;
    } else {
      const oppRow = league?.standings.find((s) => s.squadId !== myInternalId);
      const oppSlug = oppRow ? clubSlugFromSquadId(oppRow.squadId, save.leagueSlug, idToClubSlug) : null;
      if (oppSlug) {
        opponentSquad = await saveService.getSquad(save.id, save.leagueSlug, oppSlug);
      }
    }

    const tacticsRaw = await saveService.getTactics(save.id);

    let myTactics: TacticsSave;
    if (saveIdParam) {
      if (!tacticsRaw) {
        return Response.json({ error: "tactics not found for this save" }, { status: 404 });
      }
      if (!tacticsRaw.lineup || tacticsRaw.lineup.length !== 11) {
        return Response.json(
          {
            error:
              "starting lineup must have 11 players — open Formation & Tactics and click Save",
          },
          { status: 400 },
        );
      }
      myTactics = tacticsRaw;
    } else {
      const myFormationIdFallback = tacticsRaw?.formation ?? save.formation ?? "4-3-3";
      myTactics = tacticsRaw ?? {
        formation:      myFormationIdFallback,
        tactical_style: save.tactical_style ?? DEFAULT_TACTICAL_STYLE,
        lineup:         [],
      };
    }

    const myFormationId = myTactics.formation;
    const oppFormationId = "4-3-3";

    const myFormFile  = Bun.file(`${FORMATIONS_DIR}/${myFormationId}.json`);
    const oppFormFile = Bun.file(`${FORMATIONS_DIR}/${oppFormationId}.json`);

    if (saveIdParam && !(await myFormFile.exists())) {
      return Response.json({ error: `formation "${myFormationId}" not found` }, { status: 404 });
    }

    const myFormation  = (await myFormFile.exists())  ? await myFormFile.json()  : null;
    const oppFormation = (await oppFormFile.exists()) ? await oppFormFile.json() : null;

    const defaultFormation = {
      id: "4-3-3",
      attacking: [
        { role: "GK",  x: 10, y: 37 },
        { role: "LB",  x: 36, y: 11 },
        { role: "CB",  x: 38, y: 28 },
        { role: "CB",  x: 38, y: 46 },
        { role: "RB",  x: 36, y: 63 },
        { role: "CM",  x: 72, y: 24 },
        { role: "CM",  x: 72, y: 50 },
        { role: "CAM", x: 78, y: 37 },
        { role: "LW",  x: 95, y: 8  },
        { role: "ST",  x: 98, y: 37 },
        { role: "RW",  x: 95, y: 66 },
      ],
      defending: [
        { role: "GK",  x: 5,  y: 37 },
        { role: "LB",  x: 13, y: 11 },
        { role: "CB",  x: 14, y: 28 },
        { role: "CB",  x: 14, y: 46 },
        { role: "RB",  x: 13, y: 63 },
        { role: "CM",  x: 38, y: 24 },
        { role: "CM",  x: 38, y: 50 },
        { role: "CAM", x: 36, y: 37 },
        { role: "LW",  x: 50, y: 8  },
        { role: "ST",  x: 60, y: 37 },
        { role: "RW",  x: 50, y: 66 },
      ],
    };

    return Response.json({
      save,
      mySquad,
      mySquadId: myInternalId,
      fixture: matchFixture,
      opponentSquad,
      myFormation:  myFormation  ?? defaultFormation,
      oppFormation: oppFormation ?? defaultFormation,
      myLineup:     myTactics.lineup ?? [],
      myTactics,
    });
  },

  "/api/all-squads/:league": async () => {
    return Response.json({ error: "use /api/saves/:saveId/all-squads/:league" }, { status: 410 });
  },

  /**
   * Debug endpoint — simulate a full headless match and return raw JSON results.
   *
   * Query params (all optional):
   *   homeLeague  default: premier_league
   *   homeClub    default: arsenal
   *   awayLeague  default: premier_league
   *   awayClub    default: manchester_city
   *
   * Example: GET /api/debug/simulate?homeClub=chelsea&awayClub=liverpool
   */
  "/api/debug/simulate": async (req: Request) => {
    const url        = new URL(req.url);
    const homeLeague = url.searchParams.get("homeLeague") ?? "premier_league";
    const homeClub   = url.searchParams.get("homeClub")   ?? "arsenal";
    const awayLeague = url.searchParams.get("awayLeague") ?? "premier_league";
    const awayClub   = url.searchParams.get("awayClub")   ?? "manchester_city";

    const homeFile = Bun.file(`${DATA_DIR}/squads/${homeLeague}/${homeClub}.json`);
    const awayFile = Bun.file(`${DATA_DIR}/squads/${awayLeague}/${awayClub}.json`);

    if (!(await homeFile.exists())) return Response.json({ error: `squad not found: ${homeLeague}/${homeClub}` }, { status: 404 });
    if (!(await awayFile.exists())) return Response.json({ error: `squad not found: ${awayLeague}/${awayClub}` }, { status: 404 });

    const squadA = (await homeFile.json()) as Squad;
    const squadB = (await awayFile.json()) as Squad;

    const result = simulateMatch(squadA, squadB);

    // Build a name map for readable output
    const nameMap = new Map<number, string>();
    for (const p of result.players) nameMap.set(p.id, p.name ?? `#${p.id}`);

    // playerStats is a Map — convert to plain array for JSON
    const playerStats = Array.from(result.playerStats.entries()).map(([id, stats]) => ({
      id,
      name: nameMap.get(id) ?? `#${id}`,
      team: result.players.find(p => p.id === id)?.team,
      rating: Math.round((result.playerRatings[id] ?? 6) * 10) / 10,
      ...stats,
    })).sort((a, b) => (b.rating) - (a.rating));

    return Response.json({
      home: { league: homeLeague, club: homeClub },
      away: { league: awayLeague, club: awayClub },
      score: { home: result.score.A, away: result.score.B },
      durationMs: Math.round(result.durationMs),
      teamStats: result.teamStats,
      players: playerStats,
    });
  },
  /**
   * Formation balance test — simulates every formation pair with identical 10/10 squads.
   * Returns averaged stats so you can compare how balanced the formations are.
   *
   * Query params:
   *   matches  Number of games per matchup (default 10, max 50)
   *
   * Example: GET /api/debug/formation-balance?matches=20
   */
  "/api/debug/formation-balance": async (req: Request) => {
    const url = new URL(req.url);
    const matchesPerPair = parseInt(url.searchParams.get("matches") ?? "10");

    // Only the three formations currently in use
    const ACTIVE_FORMATIONS: Record<string, string> = {
      '4-3-3': 'Three forwards up top with midfield control and defensive stability.',
      '4-4-2': 'Paired strikers backed by a balanced flat four across midfield.',
      '3-5-2': 'Five midfielders dominate possession with wing-backs providing width.',
    };
    const formations: Formation[] = await Promise.all(
      Object.keys(ACTIVE_FORMATIONS).map(
        id => Bun.file(`${FORMATIONS_DIR}/${id}.json`).json() as Promise<Formation>,
      ),
    );

    // Build a 10/10 squad with a player for every detailed role
    const maxStats = {
      passing: 10, vision: 10, finishing: 10, dribbling: 10,
      speed: 10, acceleration: 10, tackling: 10, pressing: 10,
      stamina: 10, heading: 10, strength: 10, reflex: 10, jump: 10,
    };
    const roleSlots: Array<[string, string[]]> = [
      ['GK1',  ['GK']],
      ['LB1',  ['LB']],
      ['RB1',  ['RB']],
      ['LWB1', ['LWB']],
      ['RWB1', ['RWB']],
      ['CB1',  ['CB']],
      ['CB2',  ['CB']],
      ['CB3',  ['CB']],
      ['CDM1', ['CDM']],
      ['CDM2', ['CDM']],
      ['CM1',  ['CM']],
      ['CM2',  ['CM']],
      ['CM3',  ['CM']],
      ['LM1',  ['LM']],
      ['RM1',  ['RM']],
      ['CAM1', ['CAM']],
      ['LW1',  ['LW']],
      ['RW1',  ['RW']],
      ['ST1',  ['ST']],
      ['ST2',  ['ST']],
    ];
    const perfectSquad: Squad = {
      id: 'perfect',
      name: 'Perfect XI',
      colors: ['#3b82f6', '#ffffff'],
      money: 0,
      players: roleSlots.map(([name, positions], i): RosterPlayer => ({
        id: `p${i}`,
        name,
        age: 25,
        squadId: 'perfect',
        preferredFoot: 'right',
        positions,
        stats: { ...maxStats },
        profile: { summary: '', archetype: '' },
        seasonLog: emptySeasonLog(),
      })),
    };

    // Build all unique formation pairs
    const pairs: [Formation, Formation][] = [];
    for (let i = 0; i < formations.length; i++) {
      for (let j = i + 1; j < formations.length; j++) {
        pairs.push([formations[i], formations[j]]);
      }
    }

    // Split each pair across multiple workers so all cores stay busy.
    // workersPerPair defaults to cpuCount/pairs so the total worker count
    // roughly matches available hardware threads.
    const totalStart    = performance.now();
    const WORKER_URL    = new URL('./formationBalanceWorker.ts', import.meta.url);
    const cpuCount      = navigator.hardwareConcurrency ?? 4;
    const workersPerPair = Math.max(1, Math.floor(cpuCount / pairs.length));

    type WorkerRaw = {
      formationA: string; formationB: string; matches: number; draws: number;
      teamA: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number; tackles: number; interceptions: number };
      teamB: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number; tackles: number; interceptions: number };
    };

    const spawnWorker = (fA: Formation, fB: Formation, matchCount: number) =>
      new Promise<WorkerRaw>((resolve, reject) => {
        const worker = new Worker(WORKER_URL);
        worker.onmessage = (e) => { resolve(e.data as WorkerRaw); worker.terminate(); };
        worker.onerror   = (e) => { reject(e);                    worker.terminate(); };
        worker.postMessage({ squad: perfectSquad, formationA: fA, formationB: fB, matchCount });
      });

    const matchups = await Promise.all(
      pairs.map(async ([fA, fB]) => {
        const base      = Math.floor(matchesPerPair / workersPerPair);
        const remainder = matchesPerPair % workersPerPair;
        const counts    = Array.from({ length: workersPerPair }, (_, i) => base + (i < remainder ? 1 : 0));
        const parts     = await Promise.all(counts.map(n => spawnWorker(fA, fB, n)));

        // Merge raw totals from all sub-workers
        const r2 = (v: number) => Math.round(v * 100) / 100;
        const n  = matchesPerPair;
        const mA = { wins: 0, goals: 0, shots: 0, xg: 0, passComp: 0, passAtt: 0, tackles: 0, interceptions: 0 };
        const mB = { wins: 0, goals: 0, shots: 0, xg: 0, passComp: 0, passAtt: 0, tackles: 0, interceptions: 0 };
        let draws = 0;
        for (const p of parts) {
          draws       += p.draws;
          mA.wins     += p.teamA.wins;  mA.goals  += p.teamA.goals;  mA.shots  += p.teamA.shots;
          mA.xg       += p.teamA.xg;   mA.passComp += p.teamA.passComp; mA.passAtt += p.teamA.passAtt;
          mA.tackles  += p.teamA.tackles; mA.interceptions += p.teamA.interceptions;
          mB.wins     += p.teamB.wins;  mB.goals  += p.teamB.goals;  mB.shots  += p.teamB.shots;
          mB.xg       += p.teamB.xg;   mB.passComp += p.teamB.passComp; mB.passAtt += p.teamB.passAtt;
          mB.tackles  += p.teamB.tackles; mB.interceptions += p.teamB.interceptions;
        }

        return {
          formationA: fA.id,
          formationB: fB.id,
          matches: n,
          draws,
          teamA: {
            wins: mA.wins, avgGoals: r2(mA.goals / n), avgShots: r2(mA.shots / n),
            avgXg: r2(mA.xg / n), passAcc: mA.passAtt > 0 ? r2(mA.passComp / mA.passAtt * 100) : 0,
            avgTackles: r2(mA.tackles / n), avgInterceptions: r2(mA.interceptions / n),
          },
          teamB: {
            wins: mB.wins, avgGoals: r2(mB.goals / n), avgShots: r2(mB.shots / n),
            avgXg: r2(mB.xg / n), passAcc: mB.passAtt > 0 ? r2(mB.passComp / mB.passAtt * 100) : 0,
            avgTackles: r2(mB.tackles / n), avgInterceptions: r2(mB.interceptions / n),
          },
        };
      }),
    );

    // Aggregate per-formation summary across all matchups it appeared in
    const formationSummary: Record<string, {
      totalWins: number; totalLosses: number; totalDraws: number; totalGames: number;
      totalGoals: number; totalShots: number; totalXg: number;
    }> = {};
    for (const f of formations) {
      formationSummary[f.id] = { totalWins: 0, totalLosses: 0, totalDraws: 0, totalGames: 0, totalGoals: 0, totalShots: 0, totalXg: 0 };
    }
    for (const mu of matchups) {
      const sa = formationSummary[mu.formationA];
      const sb = formationSummary[mu.formationB];
      const n  = mu.matches;
      sa.totalWins   += mu.teamA.wins;  sa.totalLosses += mu.teamB.wins; sa.totalDraws += mu.draws;
      sb.totalWins   += mu.teamB.wins;  sb.totalLosses += mu.teamA.wins; sb.totalDraws += mu.draws;
      sa.totalGames  += n;              sb.totalGames  += n;
      sa.totalGoals  += mu.teamA.avgGoals * n; sb.totalGoals  += mu.teamB.avgGoals * n;
      sa.totalShots  += mu.teamA.avgShots * n; sb.totalShots  += mu.teamB.avgShots * n;
      sa.totalXg     += mu.teamA.avgXg    * n; sb.totalXg     += mu.teamB.avgXg    * n;
    }
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const summary = Object.entries(formationSummary).map(([id, s]) => ({
      formation:   id,
      description: ACTIVE_FORMATIONS[id] ?? '',
      winRate:     r2(s.totalWins   / s.totalGames * 100),
      drawRate:    r2(s.totalDraws  / s.totalGames * 100),
      lossRate:    r2(s.totalLosses / s.totalGames * 100),
      avgGoals:    r2(s.totalGoals  / s.totalGames),
      avgShots:    r2(s.totalShots  / s.totalGames),
      avgXg:       r2(s.totalXg     / s.totalGames),
    })).sort((a, b) => b.winRate - a.winRate);

    return Response.json({
      totalDurationMs: Math.round(performance.now() - totalStart),
      matchesPerPair,
      workersPerPair,
      totalWorkers: pairs.length * workersPerPair,
      formations: formations.map(f => f.id),
      summary,
      matchups,
    });
  },

  /**
   * Run one formation pair batch and return RAW totals (no averaging).
   * Designed to be called concurrently from scripts/formation-balance.ts —
   * each request stays small (≤ ~50 matches) so it never hits the server's
   * idle timeout. Concurrency is driven by how many HTTP calls the client
   * fires in parallel, not by workers on the server.
   *
   * Query params:
   *   fA       Formation id for team A (e.g. "4-3-3")
   *   fB       Formation id for team B
   *   matches  Number of games (default 25, max 100)
   *
   * Example: GET /api/debug/sim-batch?fA=4-3-3&fB=4-4-2&matches=25
   */
  "/api/debug/sim-batch": async (req: Request) => {
    const url     = new URL(req.url);
    const fAId    = url.searchParams.get("fA") ?? "";
    const fBId    = url.searchParams.get("fB") ?? "";
    const matches = Math.min(100, Math.max(1, parseInt(url.searchParams.get("matches") ?? "25", 10)));

    if (!fAId || !fBId) return Response.json({ error: "fA and fB are required" }, { status: 400 });

    const [fA, fB] = await Promise.all([
      Bun.file(`${FORMATIONS_DIR}/${fAId}.json`).json() as Promise<Formation>,
      Bun.file(`${FORMATIONS_DIR}/${fBId}.json`).json() as Promise<Formation>,
    ]);

    const maxStats = {
      passing: 10, vision: 10, finishing: 10, dribbling: 10,
      speed: 10, acceleration: 10, tackling: 10, pressing: 10,
      stamina: 10, heading: 10, strength: 10, reflex: 10, jump: 10,
    };
    const roleSlots: Array<[string, string[]]> = [
      ['GK1',  ['GK']],  ['LB1',  ['LB']],  ['RB1',  ['RB']],  ['LWB1', ['LWB']], ['RWB1', ['RWB']],
      ['CB1',  ['CB']],  ['CB2',  ['CB']],  ['CB3',  ['CB']],
      ['CDM1', ['CDM']], ['CDM2', ['CDM']],
      ['CM1',  ['CM']],  ['CM2',  ['CM']],  ['CM3',  ['CM']],
      ['LM1',  ['LM']],  ['RM1',  ['RM']],  ['CAM1', ['CAM']],
      ['LW1',  ['LW']],  ['RW1',  ['RW']],  ['ST1',  ['ST']],  ['ST2',  ['ST']],
    ];
    const squad: Squad = {
      id: 'perfect', name: 'Perfect XI', colors: ['#3b82f6', '#ffffff'], money: 0,
      players: roleSlots.map(([name, positions], i): RosterPlayer => ({
        id: `p${i}`, name, age: 25, squadId: 'perfect', preferredFoot: 'right',
        positions, stats: { ...maxStats },
        profile: { summary: '', archetype: '' }, seasonLog: emptySeasonLog(),
      })),
    };

    const start = performance.now();
    let goalsA = 0, goalsB = 0, winsA = 0, winsB = 0, draws = 0;
    let shotsA = 0, shotsB = 0, xgA = 0, xgB = 0;
    let passCompA = 0, passAttA = 0, passCompB = 0, passAttB = 0;
    let tacklesA = 0, tacklesB = 0, interceptA = 0, interceptB = 0;

    for (let m = 0; m < matches; m++) {
      const r = simulateMatch(squad, squad, fA, fB);
      goalsA += r.score.A;                       goalsB += r.score.B;
      shotsA += r.teamStats.A.shots;             shotsB += r.teamStats.B.shots;
      xgA    += r.teamStats.A.xg;                xgB    += r.teamStats.B.xg;
      passCompA += r.teamStats.A.passesCompleted; passAttA  += r.teamStats.A.passesAttempted;
      passCompB += r.teamStats.B.passesCompleted; passAttB  += r.teamStats.B.passesAttempted;
      tacklesA  += r.teamStats.A.tackles;         tacklesB  += r.teamStats.B.tackles;
      interceptA += r.teamStats.A.interceptions;  interceptB += r.teamStats.B.interceptions;
      if      (r.score.A > r.score.B) winsA++;
      else if (r.score.B > r.score.A) winsB++;
      else                            draws++;
    }

    return Response.json({
      formationA: fA.id, formationB: fB.id, matches, draws,
      durationMs: Math.round(performance.now() - start),
      teamA: { wins: winsA, goals: goalsA, shots: shotsA, xg: xgA, passComp: passCompA, passAtt: passAttA, tackles: tacklesA, interceptions: interceptA },
      teamB: { wins: winsB, goals: goalsB, shots: shotsB, xg: xgB, passComp: passCompB, passAtt: passAttB, tackles: tacklesB, interceptions: interceptB },
    });
  },

  "/api/debug/snapshot": async (req: Request) => {
    if (req.method !== 'POST') return new Response('Method Not Allowed', { status: 405 });
    try {
      const body = await req.json();
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const dir = `${process.cwd()}/debug`;
      await Bun.write(`${dir}/${timestamp}.json`, JSON.stringify(body, null, 2));
      return Response.json({ ok: true, file: `debug/${timestamp}.json` });
    } catch (e) {
      return Response.json({ error: String(e) }, { status: 500 });
    }
  },

  "/api/saves/:saveId/leagues/:leagueSlug/standings": async (req: Request & { params: Record<string, string> }) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const { saveId, leagueSlug } = req.params;
    const standings = await saveService.getLeagueStandings(saveId!, leagueSlug!);
    if (!standings) return Response.json({ error: "standings not found" }, { status: 404 });
    return Response.json(standings);
  },

  "/api/saves/:saveId/leagues/:leagueSlug/fixtures": async (req: Request & { params: Record<string, string> }) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const { saveId, leagueSlug } = req.params;
    const fixtures = await saveService.getAllFixturesForLeague(saveId!, leagueSlug!);
    return Response.json(fixtures);
  },

  "/api/saves/:saveId/leagues": async (req: Request & { params: Record<string, string> }) => {
    if (req.method !== "GET") return Response.json({ error: "method not allowed" }, { status: 405 });
    const { saveId } = req.params;
    const meta = await saveService.getMeta(saveId!);
    if (!meta) return Response.json({ error: "save not found" }, { status: 404 });
    return Response.json(meta.activeLeagues ?? []);
  },
} as const;
