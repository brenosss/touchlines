import type { PlayerRole } from '@/GameEngine/types';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';

// ── Intent multiplier types ───────────────────────────────────────────────────

type OffBallIntentKey = 'support_behind_ball' | 'lateral_unmark' | 'forward_penetration' | 'width_gain';
type IntentMultMap = Record<OffBallIntentKey, number>;

/**
 * Tactic multipliers applied to role intent weights during intent selection.
 * build_up tactic shifts the balance between support and penetration.
 */
export const INTENT_BUILD_UP: Record<'possession' | 'balanced' | 'direct', IntentMultMap> = {
  possession: { support_behind_ball: 1.4, lateral_unmark: 1.3, forward_penetration: 0.7, width_gain: 1.0 },
  balanced:   { support_behind_ball: 1.0, lateral_unmark: 1.0, forward_penetration: 1.0, width_gain: 1.0 },
  direct:     { support_behind_ball: 0.7, lateral_unmark: 1.0, forward_penetration: 1.4, width_gain: 1.0 },
};

/**
 * Width tactic multipliers applied to role intent weights during intent selection.
 */
export const INTENT_WIDTH: Record<'narrow' | 'normal' | 'wide', IntentMultMap> = {
  narrow: { support_behind_ball: 1.0, lateral_unmark: 1.0, forward_penetration: 1.0, width_gain: 0.4 },
  normal: { support_behind_ball: 1.0, lateral_unmark: 1.0, forward_penetration: 1.0, width_gain: 1.0 },
  wide:   { support_behind_ball: 1.0, lateral_unmark: 1.0, forward_penetration: 1.0, width_gain: 1.5 },
};

// ── Main config ───────────────────────────────────────────────────────────────

export const OFF_BALL_CONFIG = {
  // ── Target scoring weights ────────────────────────────────────────────────
  /** Weight of spatial openness score (reuses carry lane eval). */
  SPACE_WEIGHT:      0.40,
  /** Weight of teammate separation score at target. */
  SEPARATION_WEIGHT: 0.30,
  /** Weight of role-fit penalty (how far target is outside role bounds). */
  ROLE_FIT_WEIGHT:   0.20,
  /** Weight of ball-relation penalty (intent-specific advance checks). */
  BALL_REL_WEIGHT:   0.10,

  /** Per-yard penalty scale for targets outside role bounds. */
  ROLE_FIT_PENALTY_SCALE: 0.05,

  // ── Separation / clustering ───────────────────────────────────────────────
  /** Yards — optimal distance between teammates at projected target. */
  IDEAL_SPACING: 15,
  /** Score reduction per teammate inside IDEAL_SPACING. */
  CLUSTER_PENALTY_PER_PLAYER: 0.35,

  // ── Decision threshold ────────────────────────────────────────────────────
  /** Below this best target score → create_space (offensive roles) or idle. */
  MIN_SCORE_THRESHOLD: 0.2,

  // ── Context thresholds ────────────────────────────────────────────────────
  /** Pass score below this → strong lateral_unmark preference. */
  LOW_PASS_SCORE: 0.35,
  /** Yards radius for counting nearby opponents (local pressure). */
  LOCAL_PRESSURE_RADIUS: 6,
  /** Yards radius for counting nearby teammates (local crowding). */
  LOCAL_CROWDING_RADIUS: 10,

  // ── Formation pull (used by gameState.ts movement execution) ─────────────
  /** 0..1 — how strongly the formation slot pulls the off-ball target back. */
  FORMATION_PULL: 0.3,

  // ── Lookahead (used by gameState.ts movement execution) ──────────────────
  /** Yards — minimum projection distance (low vision). */
  BASE_LOOKAHEAD: 8,
  /** Yards — maximum projection distance (full vision). */
  MAX_LOOKAHEAD:  16,

  // ── Target generation distances ───────────────────────────────────────────
  /** Yards behind/beside ball holder for support_behind_ball targets. */
  SUPPORT_BEHIND_OFFSET: 8,
  /** Yards sideways for lateral_unmark targets. */
  LATERAL_UNMARK_OFFSET: 8,
  /** Yards lookahead for forward_penetration targets. */
  FORWARD_PENETRATION_LOOKAHEAD: 12,
  /** Yards toward touchline for width_gain targets. */
  WIDTH_GAIN_OFFSET: 12,

  // ── Ball advance penalty (forward_penetration ball-relation check) ────────
  /** Yards ahead of holder — ball-relation penalty starts here. */
  MAX_ADVANCE_THRESHOLD: 10,
  /** Yards ahead of holder — penalty reaches floor here. */
  MAX_ADVANCE_AHEAD:     30,
  /** Minimum score multiplier at full advance. */
  MAX_ADVANCE_FLOOR:     0.1,
} as const;

/**
 * Returns a carry config for off-ball spatial scoring that layers role-specific
 * weight adjustments on top of the team's tactical carry config.
 *
 * Used by scoreOffBallTarget → evaluateCarryLane (space openness component).
 */
export function getOffBallCarryConfig<T extends {
  CLEARANCE_WEIGHT: number;
  PROGRESS_WEIGHT: number;
  ANGLE_WEIGHT: number;
  CROWD_PENALTY_WEIGHT: number;
}>(role: PlayerRole, teamCfg: T): T {
  const d = roleEngine(role).offBallCarryDeltas;
  return {
    ...teamCfg,
    CLEARANCE_WEIGHT:     Math.max(0, Math.min(1, teamCfg.CLEARANCE_WEIGHT     + d.clearance)),
    PROGRESS_WEIGHT:      Math.max(0, Math.min(1, teamCfg.PROGRESS_WEIGHT      + d.progress)),
    ANGLE_WEIGHT:         Math.max(0, Math.min(1, teamCfg.ANGLE_WEIGHT         + d.angle)),
    CROWD_PENALTY_WEIGHT: Math.max(0, Math.min(1, teamCfg.CROWD_PENALTY_WEIGHT + d.crowd)),
  };
}
