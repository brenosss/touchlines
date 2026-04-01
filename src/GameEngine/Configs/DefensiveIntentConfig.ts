/**
 * DefensiveIntentConfig — static constants for scored defensive intent selection.
 * Analogous to OffBallConfig.ts for the attacking side.
 */
import type { TacticsConfig } from '@/types/tacticsTypes';

type DefIntentKey = 'hold_shape' | 'track_mark' | 'press_holder' | 'cover_pass_lane' | 'step_into_carry_lane';
type DefIntentMultMap = Record<DefIntentKey, number>;

export const INTENT_PRESSING_STYLE: Record<TacticsConfig['pressing_style'], DefIntentMultMap> = {
  low_block:  { hold_shape: 1.4, track_mark: 1.2, press_holder: 0.3, cover_pass_lane: 0.8, step_into_carry_lane: 0.6 },
  mid_block:  { hold_shape: 1.0, track_mark: 1.0, press_holder: 1.0, cover_pass_lane: 1.0, step_into_carry_lane: 1.0 },
  high_press: { hold_shape: 0.5, track_mark: 0.8, press_holder: 1.8, cover_pass_lane: 1.2, step_into_carry_lane: 1.2 },
};

export const INTENT_DEFENSIVE_LINE: Record<TacticsConfig['defensive_line'], DefIntentMultMap> = {
  deep:   { hold_shape: 1.3, track_mark: 1.2, press_holder: 0.6, cover_pass_lane: 1.0, step_into_carry_lane: 1.1 },
  normal: { hold_shape: 1.0, track_mark: 1.0, press_holder: 1.0, cover_pass_lane: 1.0, step_into_carry_lane: 1.0 },
  high:   { hold_shape: 0.7, track_mark: 0.9, press_holder: 1.4, cover_pass_lane: 1.1, step_into_carry_lane: 0.9 },
};

export const DEFENSIVE_INTENT_CONFIG = {
  CORRIDOR_HALF_WIDTH:         15,    // yds — lateral width for holderInMyCorridor
  CARRY_LANE_LOOKAHEAD:        15,    // yds — how far ahead to project holder's path
  PRESS_SCORE_THRESHOLD:       0.35, // minimum press_holder score to trigger press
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
