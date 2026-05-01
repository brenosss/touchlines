/**
 * IntentConfig — central registry mapping each TeamIntent to its scoring effects.
 *
 * Intents are transient bias signals (recomputed on possession-gain) that sit
 * on top of static tactical weights. Each intent declares multipliers for the
 * pass / carry / off-ball scoring layers and an optional flat shoot bonus.
 *
 * Adding a new intent is a one-place change: extend `TeamIntent` in types.ts,
 * then add an entry to INTENT_EFFECTS below with whichever effects apply.
 * Score functions never need to change.
 *
 * Multiplier semantics: 1.0 = no change. Values are applied to the *tactic*
 * weights (e.g. PROGRESS_WEIGHT in TeamPassWeights), so intents stack on top
 * of the tactic without overwriting it.
 */

import type { TeamIntent } from '@/GameEngine/types';
import type { TeamPassWeights, TeamCarryWeights } from '@/GameEngine/Configs/AttackConfig';
import type { PressingStyle } from '@/types/tacticsTypes';

/** Off-ball intent names (kept inline to avoid circular imports with OffBallMovement). */
type OffBallIntentName =
  | 'offer_support'
  | 'hold_space'
  | 'make_run';

/**
 * Effects an intent can declare. All fields optional — omitted fields mean
 * "no change". Numbers in pass/carry/offBall are multipliers (default 1.0).
 *
 * Intents can also affect defensive behaviour — when the team is defending,
 * `defense.pressingStyleOverride` replaces the static `pressing_style` tactic
 * key for both intent multiplier lookup (INTENT_PRESSING_STYLE) and effective
 * press range computation. This is how a `counter_attack` team can dynamically
 * switch from low_block to high_press when the situation warrants it.
 */
export interface IntentEffects {
  /** Multipliers applied to TeamPassWeights fields. */
  pass?: Partial<Record<keyof TeamPassWeights, number>>;
  /** Multipliers applied to TeamCarryWeights fields. */
  carry?: Partial<Record<keyof TeamCarryWeights, number>>;
  /** Flat add to the shoot ActionScore (after compression). Small values only — 0.05 is meaningful. */
  shoot?: { scoreBonus?: number };
  /** Multipliers applied to off-ball intent scores after tactic multipliers. */
  offBall?: Partial<Record<OffBallIntentName, number>>;
  /** Defensive overrides — applied only when the team is defending. */
  defense?: {
    /** Replaces the team's static pressing_style tactic key. */
    pressingStyleOverride?: PressingStyle;
  };
}

const NO_EFFECT: IntentEffects = {};

/**
 * The intent registry.
 *
 * counter_attack — OFFENSIVE intent. Bias long forward passes, forward carries,
 *   and forward runs. Boost PROGRESS, tolerate longer DISTANCE, accept tighter
 *   LANE. Carry leans on PROGRESS over CLEARANCE. Off-ball strongly biases
 *   make_run over offer_support and hold_space. Tiny shoot bonus to keep
 *   behaviour predictable (no forced shooting). No defensive effects — defense
 *   has its own intents (hold_shape / press_now).
 *
 * hold_shape — DEFENSIVE intent. Default defending state for the counter_attack
 *   tactic. The static low_block tactic already produces the right base shape;
 *   this intent currently has no overrides and exists as a named slot so that
 *   future iterations can layer on stricter shape behaviour (e.g. tighter
 *   compactness, deeper line) without introducing a new intent value.
 *
 * press_now — DEFENSIVE intent. Upgrade pressing to high_press. Fires when
 *   the team is defending, attackers have progressed into our half, and we
 *   have a structured defense with numerical advantage. Commits the team to
 *   hunting the ball back instead of holding shape.
 */
const INTENT_EFFECTS: Record<TeamIntent, IntentEffects> = {
  balanced: NO_EFFECT,
  counter_attack: {
    pass: {
      PROGRESS_WEIGHT:         2.2,
      DISTANCE_PENALTY_WEIGHT: 0.4,
      LANE_WEIGHT:             0.8,
    },
    carry: {
      PROGRESS_WEIGHT:      0.7,
      CLEARANCE_WEIGHT:     0.7,
      ANGLE_WEIGHT:         0.7,
      CROWD_PENALTY_WEIGHT: 1.3,
      MIN_TOTAL_SCORE:      1.4,
    },
    shoot: { scoreBonus: 0.05 },
    offBall: {
      make_run:      1.4,
      hold_space:    0.8,
      offer_support: 0.8,
    },
  },
  hold_shape: NO_EFFECT,
  press_now: {
    defense: {
      pressingStyleOverride: 'high_press',
    },
  },
};

/** Returns the registered effects for the given intent (or a frozen empty object). */
export function getIntentEffects(intent: TeamIntent): IntentEffects {
  return INTENT_EFFECTS[intent] ?? NO_EFFECT;
}

/**
 * Apply pass-multiplier overrides on top of the team's tactic weights.
 * Returns a new object — never mutates the input.
 */
export function applyPassIntent(
  weights: TeamPassWeights,
  intent:  TeamIntent,
): TeamPassWeights {
  const mults = getIntentEffects(intent).pass;
  if (!mults) return weights;
  const out = { ...weights };
  for (const [k, mult] of Object.entries(mults) as [keyof TeamPassWeights, number][]) {
    out[k] = out[k] * mult;
  }
  return out;
}

/**
 * Apply carry-multiplier overrides on top of the team's tactic weights.
 * Returns a new object — never mutates the input.
 */
export function applyCarryIntent(
  weights: TeamCarryWeights,
  intent:  TeamIntent,
): TeamCarryWeights {
  const mults = getIntentEffects(intent).carry;
  if (!mults) return weights;
  const out = { ...weights };
  for (const [k, mult] of Object.entries(mults) as [keyof TeamCarryWeights, number][]) {
    out[k] = out[k] * mult;
  }
  return out;
}

/**
 * Apply off-ball multiplier overrides to a per-intent score map.
 * Returns a new object — never mutates the input.
 */
export function applyOffBallIntent(
  scores: Record<OffBallIntentName, number>,
  intent: TeamIntent,
): Record<OffBallIntentName, number> {
  const mults = getIntentEffects(intent).offBall;
  if (!mults) return scores;
  const out = { ...scores };
  for (const [k, mult] of Object.entries(mults) as [OffBallIntentName, number][]) {
    out[k] = out[k] * mult;
  }
  return out;
}

/** Returns the flat shoot bonus for the given intent (0 when none). */
export function getShootIntentBonus(intent: TeamIntent): number {
  return getIntentEffects(intent).shoot?.scoreBonus ?? 0;
}

/**
 * Returns the intent's pressing-style override, or null when none.
 * Caller is responsible for applying it only in defending contexts —
 * the override has no meaning when the team has the ball.
 */
export function getPressingStyleOverride(intent: TeamIntent): PressingStyle | null {
  return getIntentEffects(intent).defense?.pressingStyleOverride ?? null;
}
