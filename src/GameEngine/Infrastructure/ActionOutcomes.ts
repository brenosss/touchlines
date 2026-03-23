/**
 * ActionOutcomes — centralised outcome calculations for game actions.
 *
 * Every "what happens when X is attempted?" computation lives here so it's
 * easy to find, tune, and test in one place.
 *
 * Rules:
 *   - Pure functions only — no state mutation, no side-effects.
 *   - Randomness is allowed (Math.random) but all probability formulas
 *     must be co-located here, never scattered in gameState.ts.
 *   - Imports ONLY from types.ts (same rule as DecisionTree).
 */

import type { GamePlayer } from '@/GameEngine/types';
import { tackleAngleModifier } from '@/GameEngine/Domain/PositionalAwareness';

// ── Constants ────────────────────────────────────────────────────────────────

export const PITCH_LENGTH = 115;
export const PITCH_WIDTH  = 74;

export const GOAL_Y_MIN = 33;
export const GOAL_Y_MAX = 41;

/** Maximum distance (yards) at which a GK has any chance of saving. */
export const GK_SAVE_RANGE = 5;

export const SHOT_SPEED      = 2.0;
export const TACKLE_COOLDOWN = 1.2;
/** Fixed physical tackle range in yards — all players are roughly the same size. */
export const TACKLE_RANGE    = 2.0;

// ── Interception corridor ────────────────────────────────────────────────────

/** Minimum interception corridor (yards) — even the slowest player can reach. */
export const BASE_INTERCEPTION_CORRIDOR  = 3.0;
/** Each point of normalised speed adds this many yards to the corridor. */
export const SPEED_CORRIDOR_FACTOR       = 2.0;
/** Each point of normalised acceleration adds this many yards to the corridor. */
export const ACCEL_CORRIDOR_FACTOR       = 2.0;
/** Maximum possible corridor — used as pre-filter in gameState.ts (all stats = 1.0). */
export const MAX_INTERCEPTION_CORRIDOR   = BASE_INTERCEPTION_CORRIDOR + SPEED_CORRIDOR_FACTOR + ACCEL_CORRIDOR_FACTOR;

/**
 * Compute the effective interception corridor (yards) for a specific player.
 * Faster and more explosive players can cover more ground to reach a passing lane.
 */
export function playerInterceptionCorridor(player: GamePlayer): number {
  const { speed, acceleration } = player.stats.withoutBall;
  return BASE_INTERCEPTION_CORRIDOR + speed * SPEED_CORRIDOR_FACTOR + acceleration * ACCEL_CORRIDOR_FACTOR;
}

/** Post-tackle recovery debuff — duration in seconds for each party. */
export const TACKLE_RECOVERY_WINNER_DURATION = 0.3;  // tackler wins — regain composure
export const TACKLE_RECOVERY_LOSER_DURATION  = 1.5;  // tackled player stumbles
export const TACKLE_RECOVERY_FAILED_DURATION = 1;  // failed lunge — off balance
/** Speed multiplier applied while a player is in recovery. */
export const TACKLE_RECOVERY_SPEED_FACTOR    = 0.35;

// ── Shot aim ─────────────────────────────────────────────────────────────────

export interface ShotAim {
  toX: number;
  toY: number;
}

/**
 * Compute where a shot is aimed, given the shooter's accuracy.
 * Higher accuracy → tighter spread toward the centre of the goal.
 */
export function computeShotAim(shooter: GamePlayer): ShotAim {
  const { shootAccuracy } = shooter.stats.withBall;
  const toX = shooter.attackDir === 1 ? PITCH_LENGTH : 0;

  const spread    = (GOAL_Y_MAX - GOAL_Y_MIN) * (1 - shootAccuracy);
  const aimCenter = (GOAL_Y_MIN + GOAL_Y_MAX) / 2;
  const halfRange = (GOAL_Y_MAX - GOAL_Y_MIN) / 2 + spread;
  const toY       = aimCenter + (Math.random() * 2 - 1) * halfRange;

  return { toX, toY };
}

// ── GK save ──────────────────────────────────────────────────────────────────

export interface SaveResult {
  saved: boolean;
  saveChance: number;
  gkDist: number;
  inPosts: boolean;
}

/**
 * Determine whether the GK saves the shot.
 *
 * Save probability is a linear function of distance:
 *   - gkDist === 0           → 100 % save
 *   - gkDist >= GK_SAVE_RANGE → 0 % save
 */
export function resolveGKSave(gk: GamePlayer, shotTargetY: number): SaveResult {
  const gkDist  = Math.abs(gk.y - shotTargetY);
  const inPosts = shotTargetY >= GOAL_Y_MIN && shotTargetY <= GOAL_Y_MAX;

  if (!inPosts) {
    return { saved: false, saveChance: 0, gkDist, inPosts };
  }

  const saveChance = Math.max(0, 1 - gkDist / GK_SAVE_RANGE);
  const saved = Math.random() < saveChance;

  return { saved, saveChance, gkDist, inPosts };
}

// ── Tackle ───────────────────────────────────────────────────────────────────

export interface TackleResult {
  success: boolean;
  chance: number;
}

/**
 * Roll whether a tackle attempt succeeds based on the tackler's tackling stat,
 * modified by their positional angle relative to the holder's direction of travel.
 *
 * A defender in front of the attacker (blocking their path) has a positional
 * advantage; one chasing from behind has a significant penalty.
 *
 * Angle modifiers per positional-awareness.md:
 *   front  → +0.30   (facing the attacker, in their path)
 *   side   → +0.10   (shoulder challenge)
 *   behind → −0.30   (desperate lunge from behind)
 */
export function resolveTackle(tackler: GamePlayer, holder: GamePlayer): TackleResult {
  const base    = tackler.stats.withoutBall.tackleChance;
  const angleMod = tackleAngleModifier(tackler, holder);
  const chance  = Math.max(0, Math.min(1, base + angleMod));
  const success = Math.random() < chance;
  return { success, chance };
}

// ── Interception ─────────────────────────────────────────────────────────────

export interface InterceptionResult {
  success: boolean;
  chance: number;
}

/**
 * Roll whether a pass interception succeeds.
 *
 * Chance scales linearly from the player's base `interceptionChance` (at perpDist=0)
 * down to 0 at the edge of their personal corridor (perpDist=corridor).
 *
 * @param perpDist  Perpendicular distance in yards from the defender to the pass line.
 * @param corridor  The defender's effective interception corridor.
 */
export function resolveInterception(
  interceptor: GamePlayer,
  perpDist: number,
  corridor: number,
): InterceptionResult {
  const baseChance = interceptor.stats.withoutBall.interceptionChance;
  const distFactor = Math.sqrt(Math.max(0, 1 - perpDist / corridor));
  const chance     = baseChance * distFactor;
  const success    = Math.random() < chance;
  return { success, chance };
}
