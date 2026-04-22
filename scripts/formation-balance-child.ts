/**
 * Formation Balance Child — runs N matches for ONE formation pair and
 * writes the raw totals as JSON to stdout. Spawned by formation-balance.ts.
 *
 * Stdout receives ONLY the final JSON (one line). All progress / errors go to
 * stderr so the parent can collect a clean result.
 *
 * Usage:
 *   bun scripts/formation-balance-child.ts <fA> <fB> <matches>
 */

import { simulateMatch }     from '@/GameEngine/Domain/SimulateMatch';
import { emptySeasonLog }    from '@/types/playerTypes';
import type { Formation }    from '@/GameEngine/types';
import type { Squad, RosterPlayer } from '@/types/playerTypes';

const [fAId, fBId, matchesArg] = process.argv.slice(2);
const matches = parseInt(matchesArg ?? '0', 10);

if (!fAId || !fBId || isNaN(matches) || matches < 1) {
  console.error(`Usage: bun scripts/formation-balance-child.ts <fA> <fB> <matches>`);
  process.exit(2);
}

const FORMATIONS_DIR = new URL('../src/Data/formations', import.meta.url).pathname;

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
  goalsA    += r.score.A;                     goalsB    += r.score.B;
  shotsA    += r.teamStats.A.shots;           shotsB    += r.teamStats.B.shots;
  xgA       += r.teamStats.A.xg;              xgB       += r.teamStats.B.xg;
  passCompA += r.teamStats.A.passesCompleted; passAttA  += r.teamStats.A.passesAttempted;
  passCompB += r.teamStats.B.passesCompleted; passAttB  += r.teamStats.B.passesAttempted;
  tacklesA  += r.teamStats.A.tackles;         tacklesB  += r.teamStats.B.tackles;
  interceptA += r.teamStats.A.interceptions;  interceptB += r.teamStats.B.interceptions;
  if      (r.score.A > r.score.B) winsA++;
  else if (r.score.B > r.score.A) winsB++;
  else                            draws++;

  if ((m + 1) % 25 === 0 || m + 1 === matches) {
    console.error(`[${fAId} vs ${fBId}] ${m + 1}/${matches}`);
  }
}

const result = {
  formationA: fA.id, formationB: fB.id, matches, draws,
  durationMs: Math.round(performance.now() - start),
  teamA: { wins: winsA, goals: goalsA, shots: shotsA, xg: xgA, passComp: passCompA, passAtt: passAttA, tackles: tacklesA, interceptions: interceptA },
  teamB: { wins: winsB, goals: goalsB, shots: shotsB, xg: xgB, passComp: passCompB, passAtt: passAttB, tackles: tacklesB, interceptions: interceptB },
};

process.stdout.write(JSON.stringify(result));
