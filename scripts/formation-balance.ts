/**
 * Formation Balance CLI
 *
 * Simulates every active formation pair with identical 10/10 squads
 * and writes the result JSON to stdout or a file.
 *
 * Uses the same worker-based approach as /api/debug/formation-balance.
 * Workers are sized so each handles ≤ MAX_MATCHES_PER_WORKER matches,
 * matching the behaviour that works in the server endpoint.
 *
 * Usage:
 *   bun scripts/formation-balance.ts [options]
 *
 * Options:
 *   --matches <n>   Number of games per matchup (default: 10)
 *   --out <path>    Write JSON to this file instead of stdout
 *   --pretty        Pretty-print the JSON (default: compact)
 *
 * Examples:
 *   bun scripts/formation-balance.ts --matches 200
 *   bun scripts/formation-balance.ts --matches 200 --out results.json --pretty
 */

import type { Formation } from "@/GameEngine/types";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { emptySeasonLog } from "@/types/playerTypes";

// ── CLI argument parsing ───────────────────────────────────────────────────────

const args = process.argv.slice(2);

function getArg(flag: string, defaultValue: string): string {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : defaultValue;
}

const matchesPerPair = parseInt(getArg('--matches', '10'), 10);
const outFile        = getArg('--out', '');
const pretty         = args.includes('--pretty');

/** Max matches a single worker processes before memory degrades (~50 is safe). */
const MAX_MATCHES_PER_WORKER = 50;
/** Max workers running in parallel. Bun 1.3 CLI caps out at 2 before workers starve. */
const MAX_CONCURRENT_WORKERS = 2;

if (isNaN(matchesPerPair) || matchesPerPair < 1) {
  console.error('Error: --matches must be a positive integer');
  process.exit(1);
}

// ── Setup ──────────────────────────────────────────────────────────────────────

const FORMATIONS_DIR = new URL('../src/Data/formations', import.meta.url).pathname;
const WORKER_URL     = new URL('../src/backend/formationBalanceWorker.ts', import.meta.url);

const ACTIVE_FORMATIONS: Record<string, string> = {
  '4-3-3': 'Three forwards up top with midfield control and defensive stability.',
  '4-4-2': 'Paired strikers backed by a balanced flat four across midfield.',
  '3-5-2': 'Five midfielders dominate possession with wing-backs providing width.',
};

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

// ── Run ────────────────────────────────────────────────────────────────────────

const formations: Formation[] = await Promise.all(
  Object.keys(ACTIVE_FORMATIONS).map(
    id => Bun.file(`${FORMATIONS_DIR}/${id}.json`).json() as Promise<Formation>,
  ),
);

const pairs: [Formation, Formation][] = [];
for (let i = 0; i < formations.length; i++) {
  for (let j = i + 1; j < formations.length; j++) {
    pairs.push([formations[i], formations[j]]);
  }
}

// Each worker handles at most MAX_MATCHES_PER_WORKER matches.
// This mirrors the /api/debug/formation-balance endpoint behaviour.
const workersPerPair = Math.max(1, Math.ceil(matchesPerPair / MAX_MATCHES_PER_WORKER));

console.error(`Formation balance: ${Object.keys(ACTIVE_FORMATIONS).join(' vs ')} — ${matchesPerPair} matches/pair (${workersPerPair} workers/pair)`);

type WorkerRaw = {
  formationA: string; formationB: string; matches: number; draws: number;
  teamA: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number };
  teamB: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number };
};

function spawnWorker(fA: Formation, fB: Formation, count: number): Promise<WorkerRaw> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL);
    worker.onmessage = (e) => { resolve(e.data as WorkerRaw); worker.terminate(); };
    worker.onerror   = (e) => { reject(e);                    worker.terminate(); };
    worker.postMessage({ squad: perfectSquad, formationA: fA, formationB: fB, matchCount: count });
  });
}

const totalStart = performance.now();

// Run pairs one at a time so at most workersPerPair workers are active at once.
const matchups = [];
for (const [fA, fB] of pairs) {
    const base      = Math.floor(matchesPerPair / workersPerPair);
    const remainder = matchesPerPair % workersPerPair;
    const counts    = Array.from({ length: workersPerPair }, (_, i) => base + (i < remainder ? 1 : 0));
    // Run workers in serial batches of MAX_CONCURRENT_WORKERS to avoid Bun CLI starvation.
    const parts: WorkerRaw[] = [];
    for (let i = 0; i < counts.length; i += MAX_CONCURRENT_WORKERS) {
      const batch = counts.slice(i, i + MAX_CONCURRENT_WORKERS);
      const batchResults = await Promise.all(batch.map(n => spawnWorker(fA, fB, n)));
      parts.push(...batchResults);
    }

    const r2 = (v: number) => Math.round(v * 100) / 100;
    const n  = matchesPerPair;
    const mA = { wins: 0, goals: 0, shots: 0, xg: 0, passComp: 0, passAtt: 0 };
    const mB = { wins: 0, goals: 0, shots: 0, xg: 0, passComp: 0, passAtt: 0 };
    let draws = 0;
    for (const p of parts) {
      draws += p.draws;
      mA.wins += p.teamA.wins; mA.goals += p.teamA.goals; mA.shots += p.teamA.shots;
      mA.xg   += p.teamA.xg;  mA.passComp += p.teamA.passComp; mA.passAtt += p.teamA.passAtt;
      mB.wins += p.teamB.wins; mB.goals += p.teamB.goals; mB.shots += p.teamB.shots;
      mB.xg   += p.teamB.xg;  mB.passComp += p.teamB.passComp; mB.passAtt += p.teamB.passAtt;
    }

    console.error(`  ${fA.id} vs ${fB.id}: ${mA.wins}W / ${draws}D / ${mB.wins}W`);
    matchups.push({
      formationA: fA.id,
      formationB: fB.id,
      matches: n,
      draws,
      teamA: { wins: mA.wins, avgGoals: r2(mA.goals / n), avgShots: r2(mA.shots / n), avgXg: r2(mA.xg / n), passAcc: mA.passAtt > 0 ? r2(mA.passComp / mA.passAtt * 100) : 0 },
      teamB: { wins: mB.wins, avgGoals: r2(mB.goals / n), avgShots: r2(mB.shots / n), avgXg: r2(mB.xg / n), passAcc: mB.passAtt > 0 ? r2(mB.passComp / mB.passAtt * 100) : 0 },
    });
}

// ── Aggregate ──────────────────────────────────────────────────────────────────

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
  sa.totalWins   += mu.teamA.wins;           sa.totalLosses += mu.teamB.wins;          sa.totalDraws += mu.draws;
  sb.totalWins   += mu.teamB.wins;           sb.totalLosses += mu.teamA.wins;          sb.totalDraws += mu.draws;
  sa.totalGames  += n;                       sb.totalGames  += n;
  sa.totalGoals  += mu.teamA.avgGoals * n;   sb.totalGoals  += mu.teamB.avgGoals * n;
  sa.totalShots  += mu.teamA.avgShots * n;   sb.totalShots  += mu.teamB.avgShots * n;
  sa.totalXg     += mu.teamA.avgXg * n;      sb.totalXg     += mu.teamB.avgXg * n;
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

const result = {
  totalDurationMs: Math.round(performance.now() - totalStart),
  matchesPerPair,
  formations: formations.map(f => f.id),
  summary,
  matchups,
};

// ── Output ─────────────────────────────────────────────────────────────────────

const json = pretty ? JSON.stringify(result, null, 2) : JSON.stringify(result);

if (outFile) {
  await Bun.write(outFile, json);
  console.error(`Written to ${outFile} (${Math.round(json.length / 1024)}KB) in ${result.totalDurationMs}ms`);
} else {
  process.stdout.write(json + '\n');
  console.error(`Done in ${result.totalDurationMs}ms`);
}
