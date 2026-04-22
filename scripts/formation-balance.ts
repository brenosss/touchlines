/**
 * Formation Balance CLI
 *
 * Runs every active formation pair with identical 10/10 squads and writes the
 * result JSON to stdout or a file.
 *
 * Architecture: spawns one Bun child process per formation pair, run
 * SEQUENTIALLY (one at a time). Each child runs its share of matches via
 * `simulateMatch` and prints raw totals as JSON to stdout. The parent reads
 * stdout, parses JSON, and aggregates.
 *
 * Why sequential (not parallel):
 *   - Running 3 children in parallel on macOS arm64 livelocks — the JIT
 *     spins in user space without finishing (MAP_JIT contention). A solo
 *     child does 100 matches in ~5s; 3 concurrent never finish 200.
 *   - `new Worker()` hangs on macOS arm64 (Bun #23102/#26762) — can't use it.
 *   - Sequentially, the full run is ~30s for 200 matches × 3 pairs, which
 *     is faster than the parallel version that never completes.
 *
 * Usage:
 *   bun scripts/formation-balance.ts [options]
 *
 * Options:
 *   --matches <n>   Games per matchup (default: 10)
 *   --out <path>    Write JSON to this file instead of stdout
 *   --pretty        Pretty-print the JSON (default: compact)
 *
 * Examples:
 *   bun scripts/formation-balance.ts --matches 200
 *   bun scripts/formation-balance.ts --matches 500 --out results.json --pretty
 */

// ── CLI argument parsing ───────────────────────────────────────────────────────

const args = process.argv.slice(2);

function getArg(flag: string, defaultValue: string): string {
  const idx = args.indexOf(flag);
  return idx !== -1 && args[idx + 1] ? args[idx + 1] : defaultValue;
}

const matchesPerPair = parseInt(getArg('--matches', '10'), 10);
const outFile        = getArg('--out', '');
const pretty         = args.includes('--pretty');

if (isNaN(matchesPerPair) || matchesPerPair < 1) {
  console.error('Error: --matches must be a positive integer');
  process.exit(1);
}

// ── Setup ──────────────────────────────────────────────────────────────────────

const ACTIVE_FORMATIONS: Record<string, string> = {
  '4-3-3': 'Three forwards up top with midfield control and defensive stability.',
  '4-4-2': 'Paired strikers backed by a balanced flat four across midfield.',
  '3-5-2': 'Five midfielders dominate possession with wing-backs providing width.',
};

const formationIds = Object.keys(ACTIVE_FORMATIONS);
const pairs: [string, string][] = [];
for (let i = 0; i < formationIds.length; i++) {
  for (let j = i + 1; j < formationIds.length; j++) {
    pairs.push([formationIds[i], formationIds[j]]);
  }
}

// ── Spawn one child per pair ───────────────────────────────────────────────────

type BatchRaw = {
  formationA: string; formationB: string; matches: number; draws: number; durationMs: number;
  teamA: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number; tackles: number; interceptions: number };
  teamB: { wins: number; goals: number; shots: number; xg: number; passComp: number; passAtt: number; tackles: number; interceptions: number };
};

const CHILD_SCRIPT = new URL('./formation-balance-child.ts', import.meta.url).pathname;

console.error(`Formation balance: ${formationIds.join(' vs ')} — ${matchesPerPair} matches/pair (${pairs.length} children, sequential)`);

async function runPair([fA, fB]: [string, string]): Promise<BatchRaw> {
  const proc = Bun.spawn(
    ['bun', CHILD_SCRIPT, fA, fB, String(matchesPerPair)],
    { stdout: 'pipe', stderr: 'inherit', cwd: process.cwd() },
  );
  const [stdoutText, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(`Child for ${fA} vs ${fB} exited with code ${exitCode}`);
  }
  const trimmed = stdoutText.trim();
  if (!trimmed) {
    throw new Error(`Child for ${fA} vs ${fB} produced empty stdout`);
  }
  return JSON.parse(trimmed) as BatchRaw;
}

const totalStart = performance.now();
const results: BatchRaw[] = [];
for (const pair of pairs) {
  results.push(await runPair(pair));
}

// ── Aggregate per pair ─────────────────────────────────────────────────────────

const r2 = (v: number) => Math.round(v * 100) / 100;
const matchups = results.map((pt) => {
  const n = pt.matches;
  const fA = pt.formationA;
  const fB = pt.formationB;
  console.error(`  ${fA} vs ${fB}: ${pt.teamA.wins}W / ${pt.draws}D / ${pt.teamB.wins}W (${pt.durationMs}ms)`);
  return {
    formationA: fA, formationB: fB, matches: n, draws: pt.draws,
    teamA: {
      wins: pt.teamA.wins,
      avgGoals: r2(pt.teamA.goals / n), avgShots: r2(pt.teamA.shots / n), avgXg: r2(pt.teamA.xg / n),
      passAcc: pt.teamA.passAtt > 0 ? r2(pt.teamA.passComp / pt.teamA.passAtt * 100) : 0,
      avgTackles: r2(pt.teamA.tackles / n), avgInterceptions: r2(pt.teamA.interceptions / n),
    },
    teamB: {
      wins: pt.teamB.wins,
      avgGoals: r2(pt.teamB.goals / n), avgShots: r2(pt.teamB.shots / n), avgXg: r2(pt.teamB.xg / n),
      passAcc: pt.teamB.passAtt > 0 ? r2(pt.teamB.passComp / pt.teamB.passAtt * 100) : 0,
      avgTackles: r2(pt.teamB.tackles / n), avgInterceptions: r2(pt.teamB.interceptions / n),
    },
  };
});

// ── Summary ────────────────────────────────────────────────────────────────────

const formationSummary: Record<string, {
  totalWins: number; totalLosses: number; totalDraws: number; totalGames: number;
  totalGoals: number; totalShots: number; totalXg: number;
}> = {};

for (const id of formationIds) {
  formationSummary[id] = { totalWins: 0, totalLosses: 0, totalDraws: 0, totalGames: 0, totalGoals: 0, totalShots: 0, totalXg: 0 };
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
  formations: formationIds,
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
