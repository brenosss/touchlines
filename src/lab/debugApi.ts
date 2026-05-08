/**
 * Debug API endpoints — registered by src/lab/server.ts only.
 *
 * Not exposed by the production server (src/index.ts). These are dev-only
 * tools for snapshot capture (TestScreen → POST /api/debug/snapshot) and
 * headless match simulation (GET /api/debug/simulate?homeClub=...).
 */

import type { Squad } from "@/types/playerTypes";
import { simulateMatch } from "@/GameEngine/Domain/SimulateMatch";

const DATA_DIR = new URL("../Data", import.meta.url).pathname;

export const debugApiRoutes = {
  /**
   * Simulate a full headless match and return raw JSON results.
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

    const nameMap = new Map<number, string>();
    for (const p of result.players) nameMap.set(p.id, p.name ?? `#${p.id}`);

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
};
