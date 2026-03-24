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

import type { GamePlayer, PlayerRole } from '@/GameEngine/types';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';
import { CARRY_CONFIG } from '@/GameEngine/Configs/CarryConfig';
import { getDefenseConfig } from '@/GameEngine/Configs/DefenseConfig';
import { getTeamCarryConfig } from '@/GameEngine/Configs/AttackConfig';
import { TACKLE_RANGE, DRIBBLE_ATTEMPT_RANGE, DRIBBLE_MIN_BIAS } from '@/GameEngine/Infrastructure/ActionOutcomes';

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
  dribble:      0,
  tackle:       0,
  press:        8,  // prevents presser from abandoning pursuit each tick
  support_run:  5,
  create_space: 5,
  idle:         0,
};

// ── Carry lane scoring ────────────────────────────────────────────────────────

/**
 * How clear the lane cone is ahead of the carrier.
 * Returns 0..1 — 1 = fully open, 0 = blocked by an opponent.
 */
function getClearanceScore(
  player: GamePlayer,
  dirX: number, dirY: number,
  opponents: GamePlayer[],
): number {
  const vision = player.stats.withBall.carryVision;
  if (vision <= 0) return 0;

  let minDist = vision;
  for (const opp of opponents) {
    const odx  = opp.x - player.x;
    const ody  = opp.y - player.y;
    const dist = Math.sqrt(odx * odx + ody * ody);
    if (dist > vision || dist < 0.1) continue;
    const dot   = (odx / dist) * dirX + (ody / dist) * dirY;
    if (dot < 0) continue; // behind player
    const angle = Math.acos(Math.max(-1, Math.min(1, dot)));
    if (angle <= Math.PI / 6) minDist = Math.min(minDist, dist); // 30° cone
  }
  return Math.min(1, minDist / vision);
}

/**
 * How much this lane advances the ball toward the opponent's goal.
 * Returns 0..1 — 1 = straight forward, 0 = sideways/backward.
 */
function getProgressScore(player: GamePlayer, dirX: number): number {
  return Math.max(0, dirX * player.attackDir);
}

/**
 * How well this lane aligns with the ideal direction toward the goal opening.
 * Returns 0..1 — 1 = perfectly aligned, 0 = perpendicular or away.
 */
function getAngleScore(
  player: GamePlayer,
  dirX: number, dirY: number,
  goalTargetY: number,
): number {
  const goalX  = player.attackDir === 1 ? PITCH_LENGTH : 0;
  const tgDx   = goalX - player.x;
  const tgDy   = goalTargetY - player.y;
  const tgDist = Math.sqrt(tgDx * tgDx + tgDy * tgDy);
  if (tgDist < 0.01) return 1;
  return Math.max(0, dirX * (tgDx / tgDist) + dirY * (tgDy / tgDist));
}

/**
 * Crowding penalty for the target position at the end of the lane.
 * Returns 0..1 — reduced by the player's vision (recognising and avoiding dense areas).
 */
function getCrowdPenalty(
  targetX: number, targetY: number,
  opponents: GamePlayer[],
  visionNorm: number,
): number {
  let count = 0;
  for (const opp of opponents) {
    const d = Math.sqrt((opp.x - targetX) ** 2 + (opp.y - targetY) ** 2);
    if (d <= CARRY_CONFIG.TARGET_CROWD_RADIUS) count++;
  }
  const raw = Math.min(1, count / 3); // 3+ defenders = max penalty
  return raw * (1 - visionNorm * CARRY_CONFIG.VISION_CROWD_REDUCTION);
}

/** Speed bonus — faster players exploit open forward lanes better. */
function getSpeedBonus(player: GamePlayer, progressScore: number): number {
  return player.stats.withBall.speed * progressScore * CARRY_CONFIG.SPEED_WEIGHT;
}

/** Acceleration bonus — flat contribution from the player's burst ability, regardless of proximity. */
function getAccelerationBonus(player: GamePlayer): number {
  return player.stats.withBall.acceleration * CARRY_CONFIG.ACCELERATION_WEIGHT;
}

/** Vision bonus — better vision improves recognition of productive angles. */
function getVisionBonus(player: GamePlayer, progressScore: number, angleScore: number): number {
  const visionNorm = Math.min(1, player.stats.withBall.carryVision / 18);
  return visionNorm * ((progressScore + angleScore) / 2) * CARRY_CONFIG.VISION_WEIGHT;
}

/**
 * Pressure penalty — opponents in the carrier's forward half reduce carry score.
 * Opponents behind the carrier are ignored (already beaten).
 */
function getPressurePenalty(player: GamePlayer, opponents: GamePlayer[]): number {
  const fwd = player.attackDir;
  let nearestFrontDist = Infinity;

  for (const opp of opponents) {
    const dx   = opp.x - player.x;
    const dy   = opp.y - player.y;
    const dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.01) continue;
    const forwardDot = (dx / dist) * fwd;
    if (forwardDot > -0.5 && dist < nearestFrontDist) nearestFrontDist = dist;
  }

  if (nearestFrontDist <= CARRY_CONFIG.HARD_PRESSURE_DISTANCE)   return CARRY_CONFIG.HARD_PRESSURE_PENALTY;
  if (nearestFrontDist <= CARRY_CONFIG.MEDIUM_PRESSURE_DISTANCE) return CARRY_CONFIG.MEDIUM_PRESSURE_PENALTY;
  return 0;
}

/**
 * Score a single carry lane direction.
 * Formula: baseScore + playerModifier, per carry.md.
 */
export function evaluateCarryLane(
  player: GamePlayer,
  dirX: number, dirY: number,
  goalTargetY: number,
  opponents: GamePlayer[],
  cfg: { [K in keyof typeof CARRY_CONFIG]: number },
): number {
  const targetX   = player.x + dirX * cfg.LOOKAHEAD_DISTANCE;
  const targetY   = player.y + dirY * cfg.LOOKAHEAD_DISTANCE;
  const visionNorm = Math.min(1, player.stats.withBall.carryVision / 18);

  const clearanceScore = getClearanceScore(player, dirX, dirY, opponents);
  const progressScore  = getProgressScore(player, dirX);
  const angleScore     = getAngleScore(player, dirX, dirY, goalTargetY);
  const crowdPenalty   = getCrowdPenalty(targetX, targetY, opponents, visionNorm);

  const baseScore =
    clearanceScore * cfg.CLEARANCE_WEIGHT +
    progressScore  * cfg.PROGRESS_WEIGHT  +
    angleScore     * cfg.ANGLE_WEIGHT      -
    crowdPenalty   * cfg.CROWD_PENALTY_WEIGHT;

  const roleBias          = roleEngine(player.role).carryBias;
  const speedBonus        = getSpeedBonus(player, progressScore);
  const accelerationBonus = getAccelerationBonus(player);
  const visionBonus       = getVisionBonus(player, progressScore, angleScore);
  const pressurePenalty   = getPressurePenalty(player, opponents);

  const playerModifier =
    roleBias          * CARRY_CONFIG.ROLE_BIAS_WEIGHT +
    speedBonus        +
    accelerationBonus +
    visionBonus       -
    pressurePenalty;

  return baseScore + playerModifier;
}

/**
 * Rotate a 2-D unit vector by `angle` radians.
 */
export function rot(dx: number, dy: number, angle: number): { dx: number; dy: number } {
  return {
    dx: dx * Math.cos(angle) - dy * Math.sin(angle),
    dy: dx * Math.sin(angle) + dy * Math.cos(angle),
  };
}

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
): { dx: number; dy: number } | null {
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
    const score = evaluateCarryLane(player, lane.dx, lane.dy, goalTargetY, opponents, cfg);
    if (score > bestScore) {
      bestScore = score;
      bestDx    = lane.dx;
      bestDy    = lane.dy;
      found     = true;
    }
  }

  return found ? { dx: bestDx, dy: bestDy } : null;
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
): PlayerDecision {

  // ── With ball ───────────────────────────────────────────────────────────
  if (hasBall) {
    const distToGoal = player.attackDir === 1
      ? PITCH_LENGTH - player.x
      : player.x;

    // 1. Shoot if in range (probability ramps up closer to goal)
    if (distToGoal <= player.stats.withBall.shootRange) {
      const shootChance = (1 - distToGoal / player.stats.withBall.shootRange) ** 2;
      if (Math.random() < shootChance) {
        return { type: 'shoot' };
      }
    }

    const opponents = allPlayers.filter(p => p.team !== player.team);

    // 2. Clear run on goal — only GK ahead → always carry forward
    if (isClearRunOnGoal(player, opponents)) {
      const goalX       = player.attackDir === 1 ? PITCH_LENGTH : 0;
      const goalTargetY = Math.max(GOAL_Y_MIN, Math.min(GOAL_Y_MAX, player.y));
      const tgDx        = goalX - player.x;
      const tgDy        = goalTargetY - player.y;
      const tgDist      = Math.sqrt(tgDx * tgDx + tgDy * tgDy);
      if (tgDist > 0.01) {
        return { type: 'carry', dx: tgDx / tgDist, dy: tgDy / tgDist };
      }
    }

    // 3. Dribble — defender is close; attempt 1v1 before evaluating carry lanes.
    //    Dribbling stat does NOT affect the attempt decision, only resolution.
    const carryBias = roleEngine(player.role).carryBias;
    if (carryBias >= DRIBBLE_MIN_BIAS) {
      let closestDist = Infinity;
      let closestId   = -1;
      for (const opp of opponents) {
        const d = Math.sqrt((opp.x - player.x) ** 2 + (opp.y - player.y) ** 2);
        if (d < closestDist) { closestDist = d; closestId = opp.id; }
      }
      if (closestDist <= DRIBBLE_ATTEMPT_RANGE) {
        return { type: 'dribble', targetId: closestId };
      }
    }

    // 4. Carry if a forward lane scores above the threshold (no defender in range)
    const lane = getBestCarryLane(player, opponents);
    if (lane) {
      return { type: 'carry', dx: lane.dx, dy: lane.dy };
    }

    // 5. Pass — no lane qualifies and no dribble opportunity
    return { type: 'pass' };
  }

  // ── Without ball ────────────────────────────────────────────────────────
  if (player.team === ballHolder.team) {
    return { type: 'idle' };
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
