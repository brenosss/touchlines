/**
 * Bun worker — runs N headless matches for one formation pair and returns
 * aggregated stats. Isolated module registry means Statistics/PlayerRating
 * singletons don't collide with the main thread or other workers.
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

  const n   = matchCount;
  const r2  = (v: number) => Math.round(v * 100) / 100;

  self.postMessage({
    formationA: formationA.id,
    formationB: formationB.id,
    matches: n,
    teamA: {
      wins:             winsA,
      avgGoals:         r2(goalsA / n),
      avgShots:         r2(shotsA / n),
      avgXg:            r2(xgA / n),
      passAcc:          passAttA > 0 ? r2(passCompA / passAttA * 100) : 0,
      avgTackles:       r2(tacklesA / n),
      avgInterceptions: r2(interceptA / n),
    },
    teamB: {
      wins:             winsB,
      avgGoals:         r2(goalsB / n),
      avgShots:         r2(shotsB / n),
      avgXg:            r2(xgB / n),
      passAcc:          passAttB > 0 ? r2(passCompB / passAttB * 100) : 0,
      avgTackles:       r2(tacklesB / n),
      avgInterceptions: r2(interceptB / n),
    },
    draws,
  });
};
