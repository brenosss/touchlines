/**
 * DefensiveIntentConfig — static constants for scored defensive intent selection.
 * Analogous to OffBallConfig.ts for the attacking side.
 */
import type { TacticsConfig } from '@/types/tacticsTypes';

type DefIntentKey = 'hold_shape' | 'track_mark' | 'press_holder' | 'step_into_carry_lane';
type DefIntentMultMap = Record<DefIntentKey, number>;

export const INTENT_PRESSING_STYLE: Record<TacticsConfig['pressing_style'], DefIntentMultMap> = {
  low_block:  { hold_shape: 1.4, track_mark: 1.2, press_holder: 0.3, step_into_carry_lane: 0.6 },
  mid_block:  { hold_shape: 1.0, track_mark: 1.0, press_holder: 1.0, step_into_carry_lane: 1.0 },
  high_press: { hold_shape: 0.5, track_mark: 0.8, press_holder: 1.8, step_into_carry_lane: 1.2 },
};

export const INTENT_DEFENSIVE_LINE: Record<TacticsConfig['defensive_line'], DefIntentMultMap> = {
  deep:   { hold_shape: 1.3, track_mark: 1.2, press_holder: 0.6, step_into_carry_lane: 1.1 },
  normal: { hold_shape: 1.0, track_mark: 1.0, press_holder: 1.0, step_into_carry_lane: 1.0 },
  high:   { hold_shape: 0.7, track_mark: 0.9, press_holder: 1.4, step_into_carry_lane: 0.9 },
};

export const DEFENSIVE_INTENT_CONFIG = {
  /**
   * Lateral distance used to decide if the ball carrier is in this defender's
   * general zone — drives holderInMyCorridor and the step_into_carry_lane penalty.
   * Wide enough to cover a defender's zone of responsibility (~1.5 pitch lanes).
   */
  CORRIDOR_HALF_WIDTH:         12,    // yds — lateral width for holderInMyCorridor
  /**
   * Narrower threshold for isBlockingCarryLane — the defender must be literally
   * in the carry path (goal-side AND laterally close) to hand off from
   * step_into_carry_lane to press_holder.
   */
  CARRY_BLOCK_WIDTH:           6,     // yds — lateral width for isBlockingCarryLane
  CARRY_LANE_LOOKAHEAD:        15,    // yds — how far ahead to project holder's path
  PRESS_SCORE_THRESHOLD:       0.35, // minimum press_holder score to trigger press
  /**
   * Within this distance a defender presses regardless of mark assignment.
   * Prevents abandoning a chase when already right next to the ball holder
   * due to the greedy mark-reassignment algorithm stealing the "holder is my mark"
   * condition mid-pursuit.
   */
  OPPORTUNISTIC_PRESS_RANGE:   6,    // yds
  /**
   * At full patience (patienceT=1), the opportunistic press range grows by this
   * many yards, letting more defenders become eligible to press even when the
   * holder isn't their assigned mark.
   * effectiveRange = OPPORTUNISTIC_PRESS_RANGE + patienceT² × this
   */
  PATIENCE_OPPORTUNISTIC_BONUS: 20,  // yds
  /**
   * Patience effects (press boost, shape penalty, opportunistic range expansion)
   * fade linearly to zero at this distance from the ball holder.
   * Defenders beyond this radius keep their shape regardless of how long the
   * opponent has held the ball.
   */
  PATIENCE_INFLUENCE_RADIUS:   25,  // yds
} as const;

/**
 * Possession patience — how long the defending team tolerates the opponent holding
 * the ball before time-pressure boosts pressing and erodes hold_shape.
 *
 * The influence ramps as t² (quadratic), so the effect is slow to start and
 * accelerates the longer possession goes on. The existing intent scores already
 * encode how dangerous the situation is — a high hold_shape score will naturally
 * resist the time boost longer than a weak one.
 */
export const POSSESSION_PATIENCE = {
  /** Seconds until the quadratic ramp reaches t=1 (full effect). */
  BASE_SECONDS:          15,
  /** Maximum boost applied to press_holder score at t=1. */
  PRESS_BOOST_MAX:       0.8,
  /** Maximum reduction applied to hold_shape score at t=1. */
  SHAPE_PENALTY_MAX:     0.4,
} as const;

/**
 * Press intent: small role/tactic weights need a modest scale to matter vs track_mark.
 * Keep INTENT_SCALE low enough that track_mark / carry_lane can still win.
 */
export const PRESS_HOLDER_SCORING = {
  /** Weak at outer edge of press range — must close distance for a strong press score. */
  DISTANCE_AT_EDGE:   0.12,
  DISTANCE_ON_HOLDER: 1.0,
  /** Brings press into same ballpark as other intents (order of magnitude ~1–8). */
  INTENT_SCALE:       2,
} as const;
