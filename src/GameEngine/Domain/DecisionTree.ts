/**
 * DecisionTree — pure per-player decision evaluation.
 *
 * Imports types, CarryConfig, role data (`roleEngineData`), and configs — not
 * gameState — so there is no circular dependency with the match loop. All context needed for a
 * decision is passed as arguments.
 *
 * ALL player-level choices (shoot vs pass, tackle vs press, etc.) belong
 * here. The game loop in gameState.ts should never second-guess or override
 * a decision — it only *executes* whatever the tree returns.
 *
 * Adding a new decision:
 *   1. Add a new variant to PlayerDecision
 *   2. Add the evaluation condition inside decide()
 *   3. Handle the new decision type in gameState.ts tickState()
 *   4. Document it in project-structure.md
 */

import type { GamePlayer } from '@/GameEngine/types';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';
import { CARRY_CONFIG } from '@/GameEngine/Configs/CarryConfig';
import { getDefenseConfig } from '@/GameEngine/Configs/DefenseConfig';
import { getTeamCarryConfig } from '@/GameEngine/Configs/AttackConfig';
import { evaluateCarryLane, rot } from '@/GameEngine/Domain/CarryLaneEval';
import { evaluateOffBall } from '@/GameEngine/Domain/OffBallMovement';
import {
  TACKLE_RANGE, DRIBBLE_ATTEMPT_RANGE, DRIBBLE_MIN_BIAS,
  computeXG, MAX_XG, computeOpenAngle,
} from '@/GameEngine/Infrastructure/ActionOutcomes';
import { evaluatePassLanes } from '@/GameEngine/Domain/PassLanes';
import { debugLog, isDebugEnabled } from '@/GameEngine/Suport/DebugLog';
import { gameBus } from '@/GameEngine/Infrastructure/EventBus';

const PITCH_LENGTH = 115;
const GOAL_Y_MIN   = 33;  // top post
const GOAL_Y_MAX   = 41;  // bottom post

export type PlayerDecision =
  | { type: 'carry'; dx: number; dy: number }          // withBall  → advancing with the ball
  | { type: 'shoot' }                                   // withBall  → will shoot
  | { type: 'pass' }                                    // withBall  → will pass to a teammate
  | { type: 'dribble'; targetId: number }               // withBall  → attempt to beat a close defender 1v1
  | { type: 'tackle'; targetId: number }                // withoutBall → close enough to attempt a tackle
  | { type: 'press';  targetId: number }                // withoutBall → sprinting toward the ball holder
  | { type: 'support_run';  dx: number; dy: number }   // offBall   → move into receiving position
  | { type: 'create_space'; dx: number; dy: number }   // offBall   → move away from pressure
  | { type: 'idle' }                                    // withoutBall → out of range, no action

// ── Decision short-term memory ────────────────────────────────────────────────

/** Which high-level role a player is playing this tick. */
export type DecisionPath = 'BALL_HOLDER' | 'TEAM_WITH_BALL' | 'TEAM_WITHOUT_BALL';

/** Per-player memory: the path and decision made last tick, plus remaining commitment ticks. */
export interface DecisionMemory {
  path:        DecisionPath | null;
  decision:    PlayerDecision | null;
  commitTicks: number;
}

export const EMPTY_DECISION_MEMORY: DecisionMemory = { path: null, decision: null, commitTicks: 0 };

/**
 * How many additional ticks a decision is held after it is made.
 * 0 = re-decide every tick. Higher values prevent flickering between decisions.
 */
export const COMMIT_TICKS: Record<PlayerDecision['type'], number> = {
  shoot:        0,
  carry:        5,
  pass:         0,
  dribble:      4,
  tackle:       0,
  press:        8,  // prevents presser from abandoning pursuit each tick
  support_run:  5,
  create_space: 5,
  idle:         0,
};

// ── Carry lane scoring (from CarryLaneEval) ───────────────────────────────────
// evaluateCarryLane and rot are imported from CarryLaneEval.ts and re-exported
// so that any existing callers of DecisionTree can still use them.
export { evaluateCarryLane, rot };

/**
 * Detect a clear run on goal: no outfield defender is ahead of the carrier
 * within the lateral corridor toward goal (only the GK may be ahead).
 *
 * When true, the carrier should always carry forward — do not pass backward
 * into safety when a 1v1 with the GK is available.
 */
function isClearRunOnGoal(player: GamePlayer, opponents: GamePlayer[]): boolean {
  const fwd = player.attackDir;
  for (const opp of opponents) {
    if (opp.role === 'GK') continue; // GK ahead is expected — not a blocker
    const forwardDist = (opp.x - player.x) * fwd;  // positive = ahead of carrier
    if (forwardDist <= 2) continue;                  // not meaningfully ahead
    if (Math.abs(opp.y - player.y) < CARRY_CONFIG.CLEAR_RUN_CORRIDOR) return false;
  }
  return true;
}

/**
 * Evaluate three carry lanes (straight to goal, ±30°) and return the best
 * direction — or null if all lanes score below MIN_TOTAL_SCORE.
 */
function getBestCarryLane(
  player: GamePlayer,
  opponents: GamePlayer[],
): { dx: number; dy: number; score: number } | null {
  const cfg         = getTeamCarryConfig(player.team);
  const goalX       = player.attackDir === 1 ? PITCH_LENGTH : 0;
  const goalTargetY = Math.max(GOAL_Y_MIN, Math.min(GOAL_Y_MAX, player.y));
  const tgDx        = goalX - player.x;
  const tgDy        = goalTargetY - player.y;
  const tgDist      = Math.sqrt(tgDx * tgDx + tgDy * tgDy);
  if (tgDist < 0.01) return null;

  const baseDx = tgDx / tgDist;
  const baseDy = tgDy / tgDist;

  const lanes = [
    { dx: baseDx, dy: baseDy },
    rot(baseDx, baseDy, -Math.PI / 6),
    rot(baseDx, baseDy, +Math.PI / 6),
  ];

  let bestDx    = 0;
  let bestDy    = 0;
  let bestScore: number = cfg.MIN_TOTAL_SCORE;
  let found     = false;

  for (const lane of lanes) {
    const rawScore = evaluateCarryLane(player, lane.dx, lane.dy, goalTargetY, opponents, cfg);

    // Soft role-fit penalty: deduct per yard the projected target is outside bounds.
    const targetX    = player.x + lane.dx * cfg.LOOKAHEAD_DISTANCE;
    const targetY    = player.y + lane.dy * cfg.LOOKAHEAD_DISTANCE;
    const xOverrun   = Math.max(0, targetX - player.bounds.maxX, player.bounds.minX - targetX);
    const yOverrun   = Math.max(0, targetY - player.bounds.maxY, player.bounds.minY - targetY);
    let penalty      = (xOverrun + yOverrun) * cfg.ROLE_FIT_PENALTY_SCALE;

    // Byline penalty: forward lanes lose score in the last BYLINE_PENALTY_START yards.
    // Lateral lanes (crosses, cutbacks) are unaffected.
    const endLineX        = player.attackDir === 1 ? PITCH_LENGTH : 0;
    const distToEndLine   = (endLineX - player.x) * player.attackDir;
    const forwardComp     = Math.max(0, lane.dx * player.attackDir);
    if (distToEndLine < cfg.BYLINE_PENALTY_START && forwardComp > 0) {
      const t = 1 - distToEndLine / cfg.BYLINE_PENALTY_START; // 0 at 5 yds, 1 at endline
      penalty += t * forwardComp * cfg.BYLINE_MAX_PENALTY;
    }

    const score = rawScore - penalty;

    if (score > bestScore) {
      bestScore = score;
      bestDx    = lane.dx;
      bestDy    = lane.dy;
      found     = true;
    }
  }

  return found ? { dx: bestDx, dy: bestDy, score: bestScore } : null;
}

// ── Ball-holder unified scoring ───────────────────────────────────────────────

const MIN_ACTION_SCORE = 0.15;

interface ActionScore {
  type: 'shoot' | 'pass' | 'carry' | 'dribble';
  score: number;
  targetId?: number;
  dx?: number;
  dy?: number;
}


/**
 * The xG value at which this role considers a shot "certain enough to take".
 * xG is divided by this threshold and clamped to 1 before quadratic scoring,
 * so ST will shoot eagerly at moderate xG while CB will only shoot at high xG.
 */
const SHOOT_THRESHOLD: Record<string, number> = {
  ST:  0.25,
  LW:  0.30, RW:  0.30,
  CAM: 0.29,
  LM:  0.42, RM:  0.42,
  CM:  0.50,
  CDM: 0.60,
  LWB: 0.65, RWB: 0.65,
  LB:  0.72, RB:  0.72,
  CB:  0.78,
  GK:  9.99, // effectively never
};

function evalShoot(player: GamePlayer, opponents: GamePlayer[]): ActionScore {
  const goalX = player.attackDir === 1 ? PITCH_LENGTH : 0;
  const dist  = Math.abs(goalX - player.x);

  const openAngle = computeOpenAngle(player.x, player.y, goalX);
  const pressure  = opponents.filter(p => Math.hypot(p.x - player.x, p.y - player.y) < 5).length;
  const xg        = computeXG(dist, openAngle, pressure);

  // Scale xG by role eagerness: ST treats 0.25 xG as score=1; CB needs ~0.78 xG to reach score=1.
  const threshold = SHOOT_THRESHOLD[player.role] ?? 0.50;
  const scaled    = Math.min(xg / threshold, 1.0);
  return { type: 'shoot', score: scaled * scaled };
}

function evalPass(player: GamePlayer, opponents: GamePlayer[], allPlayers: GamePlayer[]): ActionScore {
  const teammates = allPlayers.filter(p => p.team === player.team && p.id !== player.id);
  if (teammates.length === 0) return { type: 'pass', score: 0 };

  const lanes = evaluatePassLanes(player, teammates, opponents);
  const best  = lanes.reduce((a, b) => b.score > a.score ? b : a);

  return { type: 'pass', score: best.score, targetId: best.toId };
}

function evalCarry(player: GamePlayer, opponents: GamePlayer[]): ActionScore {
  // Clear run on goal → always carry, score = 1
  if (isClearRunOnGoal(player, opponents)) {
    const goalX       = player.attackDir === 1 ? PITCH_LENGTH : 0;
    const goalTargetY = Math.max(GOAL_Y_MIN, Math.min(GOAL_Y_MAX, player.y));
    const tgDx = goalX - player.x;
    const tgDy = goalTargetY - player.y;
    const tgDist = Math.sqrt(tgDx * tgDx + tgDy * tgDy);
    if (tgDist > 0.01) {
      return { type: 'carry', score: 1.0, dx: tgDx / tgDist, dy: tgDy / tgDist };
    }
  }

  const lane = getBestCarryLane(player, opponents);
  if (!lane) return { type: 'carry', score: 0 };

  return { type: 'carry', score: Math.min(1, lane.score), dx: lane.dx, dy: lane.dy };
}

function evalDribble(player: GamePlayer, opponents: GamePlayer[]): ActionScore {
  if (roleEngine(player.role).carryBias < DRIBBLE_MIN_BIAS) {
    return { type: 'dribble', score: 0 };
  }

  let closestDist = Infinity;
  let closest: GamePlayer | null = null;
  for (const opp of opponents) {
    const d = Math.sqrt((opp.x - player.x) ** 2 + (opp.y - player.y) ** 2);
    if (d < closestDist) { closestDist = d; closest = opp; }
  }

  if (!closest || closestDist > DRIBBLE_ATTEMPT_RANGE) {
    return { type: 'dribble', score: 0 };
  }

  // How much the defender is blocking forward progress (0 = behind, 1 = directly ahead).
  // Only worth dribbling if the defender is actually in the way.
  const fwdDx        = (closest.x - player.x) * player.attackDir;
  const fwdDist      = Math.sqrt((closest.x - player.x) ** 2 + (closest.y - player.y) ** 2);
  const forwardBlock = fwdDist > 0 ? Math.max(0, fwdDx / fwdDist) : 0;

  // Role tendency: wingers/attackers actively seek 1v1s; defenders avoid them.
  const roleTendency = roleEngine(player.role).carryBias; // 0..1

  // Score = role says "I like dribbling" AND the defender is actually blocking me.
  // No execution quality here — that belongs in resolveDribble (gameState.ts).
  const score = roleTendency * 0.6 + forwardBlock * 0.4;
  return { type: 'dribble', score, targetId: closest.id };
}

function decideBallHolder(player: GamePlayer, allPlayers: GamePlayer[]): PlayerDecision {
  const opponents = allPlayers.filter(p => p.team !== player.team);

  const sh = evalShoot(player, opponents);
  const ps = evalPass(player, opponents, allPlayers);
  const ca = evalCarry(player, opponents);
  const dr = evalDribble(player, opponents);
  const actions: ActionScore[] = [sh, ps, ca, dr];

  const best = actions.reduce((a, b) => b.score > a.score ? b : a);

  if (isDebugEnabled()) {
    gameBus.emit('decisionScores', {
      playerName: player.name,
      playerId:   player.id,
      shoot:      sh.score,
      pass:       ps.score,
      carry:      ca.score,
      dribble:    dr.score,
      best:       best.type,
    });
  }

  if (best.score < MIN_ACTION_SCORE) {
    const lane = getBestCarryLane(player, opponents);
    if (lane) return { type: 'carry', dx: lane.dx, dy: lane.dy };
    return { type: 'pass' };
  }

  switch (best.type) {
    case 'shoot':   return { type: 'shoot' };
    case 'pass':    return { type: 'pass' };
    case 'carry':   return { type: 'carry', dx: best.dx!, dy: best.dy! };
    case 'dribble': return { type: 'dribble', targetId: best.targetId! };
  }
}

// ── Public decision entry point ───────────────────────────────────────────────

/**
 * Evaluate what a single player should do this tick.
 *
 * @param player        The player being evaluated.
 * @param ballHolder    The player currently holding the ball (or last holder during flight).
 * @param hasBall       True if `player` is the ball holder.
 * @param ballInFlight  True if a pass or shot is currently in flight.
 * @param allPlayers    All players — used by the carry lane scan.
 */
export function decide(
  player: GamePlayer,
  ballHolder: GamePlayer,
  hasBall: boolean,
  ballInFlight: boolean,
  allPlayers: GamePlayer[],
  offsideLine: number | null,
): PlayerDecision {

  // ── With ball — unified scoring ─────────────────────────────────────────
  if (hasBall) {
    return decideBallHolder(player, allPlayers);
  }

  // ── Attacking teammate (off-ball) ───────────────────────────────────────
  if (player.team === ballHolder.team) {
    if (player.role === 'GK') return { type: 'idle' };
    return evaluateOffBall(player, ballHolder, allPlayers, offsideLine);
  }

  const dx   = ballHolder.x - player.x;
  const dy   = ballHolder.y - player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);

  const wb = player.stats.withoutBall;

  // Tackle is always available regardless of press rank
  if (dist <= TACKLE_RANGE) {
    return { type: 'tackle', targetId: ballHolder.id };
  }

  // ── Coordinated press assignment ─────────────────────────────────────────
  // Rank all teammates (same defending team) by distance to the ball holder.
  //   Rank 0 = primary presser  — the single closest defender
  //   Rank 1 = secondary presser — may join if within PRESS_INTENSITY-gated range
  //   Rank 2+ = maintain defensive structure (handled by Positioning.ts)
  //
  // GK never presses — always holds position.
  if (player.role === 'GK') {
    return { type: 'idle' };
  }

  const defenders = allPlayers.filter(p => p.team === player.team);
  const ranked = defenders
    .map(p => {
      const ddx = ballHolder.x - p.x;
      const ddy = ballHolder.y - p.y;
      return { id: p.id, dist: Math.sqrt(ddx * ddx + ddy * ddy) };
    })
    .sort((a, b) => a.dist - b.dist);

  const rank = ranked.findIndex(o => o.id === player.id);

  const cfg = getDefenseConfig(player.team);
  const accelBonus = wb.acceleration * cfg.PRESS_ACCEL_RANGE_BONUS;

  // Primary: closest defender uses their full pressRange + acceleration bonus
  if (rank === 0 && dist <= wb.pressRange + accelBonus) {
    return { type: 'press', targetId: ballHolder.id };
  }

  // Secondary: second-closest may join within a range gated by PRESS_INTENSITY.
  // PRESS_INTENSITY 0 = no secondary pressing; 1 = secondary presses up to 20 yds
  const secondaryRange = 20 * cfg.PRESS_INTENSITY;
  if (rank === 1 && dist <= secondaryRange + accelBonus * 0.5) {
    return { type: 'press', targetId: ballHolder.id };
  }

  return { type: 'idle' };
}
