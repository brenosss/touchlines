import type { PlayerRole } from '@/GameEngine/types';

export const OFF_BALL_CONFIG = {
  BASE_WEIGHT:       0.40,
  PASS_WEIGHT:       0.35,
  SEPARATION_WEIGHT: 0.25,

  IDEAL_SPACING: 15,
  // Penalty subtracted from separation score per teammate inside IDEAL_SPACING.
  // Two teammates within spacing = score reduced by 2 × this value.
  CLUSTER_PENALTY_PER_PLAYER: 0.35,
  MIN_SCORE_THRESHOLD: 0.3,

  PASS_LANE_WEIGHT:     0.6,
  PASS_DISTANCE_WEIGHT: 0.4,

  FORMATION_PULL: 0.3,

  BASE_LOOKAHEAD: 8,
  MAX_LOOKAHEAD:  16,

  VISION_WEIGHT: 0.12,

  // How many yards ahead of the ball holder a player can be before
  // forward-lane scores are penalised. Beyond this the penalty scales
  // linearly until it reaches MAX_ADVANCE_FLOOR at MAX_ADVANCE_AHEAD yards.
  MAX_ADVANCE_THRESHOLD: 10,  // yards — no penalty below this
  MAX_ADVANCE_AHEAD:     30,  // yards — score floor reached here
  MAX_ADVANCE_FLOOR:     0.1, // minimum multiplier at full advance
} as const;

/**
 * Per-role carry-weight deltas for off-ball lane evaluation.
 *
 * These are ADDED on top of the team's tactical carry config, so tactics
 * still set the base character and roles shift it further.
 * Values can be negative. After applying, weights are clamped to [0, 1].
 *
 * dropLaneBias — flat bonus added to the drop-lane score (the lane pointing
 * back toward the ball holder). Higher = role prefers dropping to support
 * the ball carrier over making forward runs.
 *
 * widthBias — flat bonus added to lanes that move the player away from the
 * pitch centre toward their touchline. Sign is computed at runtime from the
 * player's Y position so the same value works for both left and right.
 * Higher = role strongly prefers staying/moving wide.
 *
 * Design intent:
 *   Forwards  → progress dominant, rarely drop back
 *   Wingers   → wide preference strong, some progress
 *   Wide MFs  → moderate width preference
 *   Central MFs → clearance dominant, support defenders
 *   Wide backs → width preference, drop to support
 *   Defenders → heavy clearance bias, minimal progress interest
 */
export const OFF_BALL_ROLE_CARRY_DELTAS: Record<
  PlayerRole,
  { clearance: number; progress: number; angle: number; crowd: number; dropLaneBias: number; widthBias: number }
> = {
  ST:  { clearance: -0.10, progress: +0.15, angle: +0.05, crowd: -0.05, dropLaneBias: 0.00, widthBias: 0.00 },
  LW:  { clearance: -0.05, progress: +0.10, angle: -0.05, crowd: -0.05, dropLaneBias: 0.05, widthBias: 0.35 },
  RW:  { clearance: -0.05, progress: +0.10, angle: -0.05, crowd: -0.05, dropLaneBias: 0.05, widthBias: 0.35 },
  CAM: { clearance:  0.00, progress: +0.05, angle:  0.00, crowd:  0.00, dropLaneBias: 0.50, widthBias: 0.00 },
  CM:  { clearance: +0.12, progress: -0.10, angle: -0.05, crowd: +0.05, dropLaneBias: 0.80, widthBias: 0.00 },
  LM:  { clearance: +0.10, progress: -0.08, angle: -0.05, crowd: +0.05, dropLaneBias: 0.15, widthBias: 0.20 },
  RM:  { clearance: +0.10, progress: -0.08, angle: -0.05, crowd: +0.05, dropLaneBias: 0.15, widthBias: 0.20 },
  CDM: { clearance: +0.15, progress: -0.15, angle: -0.05, crowd: +0.10, dropLaneBias: 0.95, widthBias: 0.00 },
  LB:  { clearance: +0.15, progress: -0.20, angle: -0.05, crowd: +0.10, dropLaneBias: 0.05, widthBias: 0.15 },
  RB:  { clearance: +0.15, progress: -0.20, angle: -0.05, crowd: +0.10, dropLaneBias: 0.05, widthBias: 0.15 },
  LWB: { clearance: +0.12, progress: -0.15, angle: -0.05, crowd: +0.08, dropLaneBias: 0.05, widthBias: 0.30 },
  RWB: { clearance: +0.12, progress: -0.15, angle: -0.05, crowd: +0.08, dropLaneBias: 0.05, widthBias: 0.30 },
  CB:  { clearance: +0.18, progress: -0.22, angle: -0.05, crowd: +0.12, dropLaneBias: 0.00, widthBias: 0.00 },
  GK:  { clearance:  0.00, progress:  0.00, angle:  0.00, crowd:  0.00, dropLaneBias: 0.00, widthBias: 0.00 },
};

/**
 * Returns a carry config for off-ball lane scoring that layers role-specific
 * weight adjustments on top of the team's tactical carry config.
 *
 * Caller: OffBallMovement.ts — pass result to evaluateCarryLane().
 */
export function getOffBallCarryConfig<T extends {
  CLEARANCE_WEIGHT: number;
  PROGRESS_WEIGHT: number;
  ANGLE_WEIGHT: number;
  CROWD_PENALTY_WEIGHT: number;
}>(role: PlayerRole, teamCfg: T): T {
  const d = OFF_BALL_ROLE_CARRY_DELTAS[role];
  return {
    ...teamCfg,
    CLEARANCE_WEIGHT:     Math.max(0, Math.min(1, teamCfg.CLEARANCE_WEIGHT     + d.clearance)),
    PROGRESS_WEIGHT:      Math.max(0, Math.min(1, teamCfg.PROGRESS_WEIGHT      + d.progress)),
    ANGLE_WEIGHT:         Math.max(0, Math.min(1, teamCfg.ANGLE_WEIGHT         + d.angle)),
    CROWD_PENALTY_WEIGHT: Math.max(0, Math.min(1, teamCfg.CROWD_PENALTY_WEIGHT + d.crowd)),
  };
}
