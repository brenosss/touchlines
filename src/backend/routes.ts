import { saveRoutes } from "@/backend/saves";
import { advanceDayRoutes } from "@/backend/advanceDay";
import { transferRoutes } from "@/backend/transfers";
import { saveService } from "@/backend/SaveService";
import type { SaveMeta } from "@/backend/SaveService";
import { readdir } from "fs/promises";
import type { Squad } from "@/types/playerTypes";
import { emptySeasonLog } from "@/types/playerTypes";
import { simulateMatch } from "@/GameEngine/Domain/SimulateMatch";

const DATA_DIR       = new URL("../Data",            import.meta.url).pathname;
const FORMATIONS_DIR = new URL("../Data/formations", import.meta.url).pathname;

export const apiRoutes = {
  ...saveRoutes,
  ...advanceDayRoutes,
  ...transferRoutes,

  "/api/logos/:league/:club": async (req: Request & { params: Record<string, string> }) => {
    const { league, club } = req.params;
    const file = Bun.file(`${DATA_DIR}/squads/${league}/${club}.svg`);
    if (!(await file.exists()))
      return new Response("not found", { status: 404 });
    return new Response(file, { headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=86400" } });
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
   * Returns everything the match screen needs to start a live game:
   *   - The user's active save (most recently updated)
   *   - The user's squad
   *   - An opponent squad (highest-ranked team in the same league that isn't the user)
   *   - Formation role lists for both teams
   */
  "/api/match-setup": async () => {
    const saves = await saveService.listSaves();
    const save: SaveMeta | null = saves[0] ?? null;
    if (!save) return Response.json({ error: "no save found" }, { status: 404 });

    const mySquad = await saveService.getSquad(save.id, save.leagueSlug, save.clubSlug);
    if (!mySquad) return Response.json({ error: "squad not found" }, { status: 404 });

    const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
    const leagues    = (await leagueFile.json()) as Array<{
      slug: string;
      standings: Array<{ squadId: string }>;
    }>;
    const league    = leagues.find((l) => l.slug === save.leagueSlug);
    const mySquadId = `${save.leagueSlug}_${save.clubSlug}`;
    const oppRow    = league?.standings.find((s) => s.squadId !== mySquadId);
    const oppSlug   = oppRow?.squadId.replace(`${save.leagueSlug}_`, "") ?? null;

    let opponentSquad = null;
    if (oppSlug) {
      opponentSquad = await saveService.getSquad(save.id, save.leagueSlug, oppSlug);
    }

    const tactics        = await saveService.getTactics(save.id);
    const myFormationId  = tactics?.formation ?? save.formation ?? "4-3-3";
    const oppFormationId = "4-3-3";

    const myFormFile  = Bun.file(`${FORMATIONS_DIR}/${myFormationId}.json`);
    const oppFormFile = Bun.file(`${FORMATIONS_DIR}/${oppFormationId}.json`);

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
      opponentSquad,
      myFormation:  myFormation  ?? defaultFormation,
      oppFormation: oppFormation ?? defaultFormation,
      myLineup:     tactics?.lineup ?? [],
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
} as const;
