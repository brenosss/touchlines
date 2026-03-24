import type { PlayerRole } from '@/GameEngine/types';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';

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
 * Returns a carry config for off-ball lane scoring that layers role-specific
 * weight adjustments from `roles.json` (`engine.offBallCarryDeltas`) on top of
 * the team's tactical carry config.
 *
 * Caller: OffBallMovement.ts — pass result to evaluateCarryLane().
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
