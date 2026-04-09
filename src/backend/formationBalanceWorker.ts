/**
 * Bun worker — runs N headless matches for one formation pair and returns
 * raw totals. Isolated module registry means Statistics/PlayerRating
 * singletons never collide across workers.
 *
 * Returns raw sums (not averages) so the main thread can aggregate across
 * multiple workers per pair before computing final averages.
 */

import { simulateMatch } from '@/GameEngine/Domain/SimulateMatch';
import type { Formation } from '@/GameEngine/types';
import type { Squad } from '@/types/playerTypes';

interface WorkerInput {
  squad:      Squad;
  formationA: Formation;
  formationB: Formation;
  matchCount: number;
}

self.onmessage = (e: MessageEvent<WorkerInput>) => {
  const { squad, formationA, formationB, matchCount } = e.data;

  let goalsA = 0, goalsB = 0, winsA = 0, winsB = 0, draws = 0;
  let shotsA = 0, shotsB = 0, xgA = 0, xgB = 0;
  let passCompA = 0, passAttA = 0, passCompB = 0, passAttB = 0;
  let tacklesA = 0, tacklesB = 0, interceptA = 0, interceptB = 0;

  for (let m = 0; m < matchCount; m++) {
    const r = simulateMatch(squad, squad, formationA, formationB);
    goalsA    += r.score.A;                       goalsB    += r.score.B;
    shotsA    += r.teamStats.A.shots;             shotsB    += r.teamStats.B.shots;
    xgA       += r.teamStats.A.xg;                xgB       += r.teamStats.B.xg;
    passCompA += r.teamStats.A.passesCompleted;   passAttA  += r.teamStats.A.passesAttempted;
    passCompB += r.teamStats.B.passesCompleted;   passAttB  += r.teamStats.B.passesAttempted;
    tacklesA  += r.teamStats.A.tackles;           tacklesB  += r.teamStats.B.tackles;
    interceptA += r.teamStats.A.interceptions;    interceptB += r.teamStats.B.interceptions;
    if (r.score.A > r.score.B) winsA++;
    else if (r.score.B > r.score.A) winsB++;
    else draws++;
  }

  self.postMessage({
    formationA: formationA.id,
    formationB: formationB.id,
    matches: matchCount,
    draws,
    teamA: { wins: winsA, goals: goalsA, shots: shotsA, xg: xgA, passComp: passCompA, passAtt: passAttA, tackles: tacklesA, interceptions: interceptA },
    teamB: { wins: winsB, goals: goalsB, shots: shotsB, xg: xgB, passComp: passCompB, passAtt: passAttB, tackles: tacklesB, interceptions: interceptB },
  });
};
