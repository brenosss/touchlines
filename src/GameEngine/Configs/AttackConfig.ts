/**
 * AttackConfig — base constants for attacking positioning, and per-team
 * pass / carry scoring weights driven by the build_up tactic.
 *
 * Per-team configs are stored separately so Team A and Team B can use
 * different tactical settings simultaneously.
 *
 * Consumers:
 *   ATTACK_CONFIG            → Positioning.ts (positioning weights, global)
 *   getTeamPassConfig(team)  → PassLanes.ts   (pass scoring weights, per-team)
 *   getTeamCarryConfig(team) → DecisionTree.ts (carry lane weights, per-team)
 *
 * Updated by applyTeamAttackConfig(team, tactics) — call alongside
 * applyTeamTacticsConfig(team, tactics) when tactics change.
 */

import type { TeamId } from '@/GameEngine/types';
import type { TacticsConfig } from '@/types/tacticsTypes';
import { PASS_CONFIG } from '@/GameEngine/Configs/PassConfig';
import { CARRY_CONFIG } from '@/GameEngine/Configs/CarryConfig';

// ── Global positioning constants (not per-team yet) ───────────────────────────

export const ATTACK_CONFIG = {
  /** 0..1 — how wide the team stretches when attacking. */
  ATTACK_WIDTH: 0.6,
  /** Yards — optimal spacing between support players. */
  SUPPORT_DISTANCE: 12,
  /** 0..1 — frequency of forward attacking runs (future use). */
  RUN_FREQUENCY: 0.4,
  /** 0..1 — how freely players move away from their formation anchor. */
  POSITIONAL_FREEDOM: 0.5,
  /** 0..1 — how strongly nearby players drift toward the ball to create support. */
  BALL_INFLUENCE_WEIGHT: 0.6,
  /** 0..1 — how strongly players push away from close teammates to maintain spacing. */
  SPACING_WEIGHT: 0.3,
  /** 0..1 — how well attackers correct their position to stay onside (1 = perfect, 0 = oblivious). */
  OFFSIDE_AWARENESS: 0.85,
  /** Yards — how far behind the offside line attackers aim to sit (small = aggressive, large = safe). */
  OFFSIDE_MARGIN: 1.0,
} as const;

// ── Per-team pass scoring weights (driven by build_up) ────────────────────────

/** Subset of PASS_CONFIG scoring weights that build_up tactics override. */
export interface TeamPassWeights {
  /** How much forward progress matters in pass selection. */
  PROGRESS_WEIGHT:         number;
  /** How much lane clarity matters (risk of interception). */
  LANE_WEIGHT:             number;
  /** How much open space around the receiver matters. */
  RECEIVER_SPACE_WEIGHT:   number;
  /** How heavily long passes are penalised. */
  DISTANCE_PENALTY_WEIGHT: number;
  /** How much passing into dangerous positions near goal is rewarded. */
  GOAL_PROXIMITY_WEIGHT:   number;
  /** Minimum score a pass must reach to be selected over other actions. */
  MIN_PASS_SCORE:          number;
}

const PASS_WEIGHT_DEFAULTS: TeamPassWeights = {
  PROGRESS_WEIGHT:         PASS_CONFIG.PROGRESS_WEIGHT,
  LANE_WEIGHT:             PASS_CONFIG.LANE_WEIGHT,
  RECEIVER_SPACE_WEIGHT:   PASS_CONFIG.RECEIVER_SPACE_WEIGHT,
  DISTANCE_PENALTY_WEIGHT: PASS_CONFIG.DISTANCE_PENALTY_WEIGHT,
  GOAL_PROXIMITY_WEIGHT:   PASS_CONFIG.GOAL_PROXIMITY_WEIGHT,
  MIN_PASS_SCORE:          PASS_CONFIG.MIN_PASS_SCORE,
};

/**
 * Pass scoring weights per build_up style.
 *
 * possession — safe, patient: lane clarity and receiver space dominate;
 *              forward progress less valued; long passes penalised more.
 * balanced   — PASS_CONFIG defaults.
 * direct     — progressive: forward progress dominates; long balls and
 *              tighter lanes are acceptable; lower threshold to pass.
 */
const BUILD_UP_PASS: Record<TacticsConfig['build_up'], TeamPassWeights> = {
  possession: {
    PROGRESS_WEIGHT:         0.15,
    LANE_WEIGHT:             0.50,
    RECEIVER_SPACE_WEIGHT:   0.50,
    DISTANCE_PENALTY_WEIGHT: 0.25,
    GOAL_PROXIMITY_WEIGHT:   0.15,
    MIN_PASS_SCORE:          0.50,
  },
  balanced: { ...PASS_WEIGHT_DEFAULTS },
  direct: {
    PROGRESS_WEIGHT:         0.60,
    LANE_WEIGHT:             0.20,
    RECEIVER_SPACE_WEIGHT:   0.15,
    DISTANCE_PENALTY_WEIGHT: 0.05,
    GOAL_PROXIMITY_WEIGHT:   0.40,
    MIN_PASS_SCORE:          0.35,
  },
};

const TEAM_PASS_WEIGHTS: Record<TeamId, TeamPassWeights> = {
  A: { ...PASS_WEIGHT_DEFAULTS },
  B: { ...PASS_WEIGHT_DEFAULTS },
};

/**
 * Returns the full pass scoring config for the given team.
 * Spatial constants (BLOCK_RADIUS, CLEAR_RADIUS, etc.) are never overridden.
 */
export function getTeamPassConfig(team: TeamId): { [K in keyof typeof PASS_CONFIG]: number } {
  return { ...PASS_CONFIG, ...TEAM_PASS_WEIGHTS[team] };
}

// ── Per-team carry lane weights (driven by build_up) ──────────────────────────

/** Subset of CARRY_CONFIG lane weights that build_up tactics override. */
export interface TeamCarryWeights {
  CLEARANCE_WEIGHT:     number;
  PROGRESS_WEIGHT:      number;
  ANGLE_WEIGHT:         number;
  CROWD_PENALTY_WEIGHT: number;
  /** Minimum total score a lane must reach to choose carry over pass. */
  MIN_TOTAL_SCORE:      number;
}

const CARRY_WEIGHT_DEFAULTS: TeamCarryWeights = {
  CLEARANCE_WEIGHT:     CARRY_CONFIG.CLEARANCE_WEIGHT,
  PROGRESS_WEIGHT:      CARRY_CONFIG.PROGRESS_WEIGHT,
  ANGLE_WEIGHT:         CARRY_CONFIG.ANGLE_WEIGHT,
  CROWD_PENALTY_WEIGHT: CARRY_CONFIG.CROWD_PENALTY_WEIGHT,
  MIN_TOTAL_SCORE:      CARRY_CONFIG.MIN_TOTAL_SCORE,
};

/**
 * Carry lane weights per build_up style.
 *
 * direct     — progress dominates; less worried about clearance / crowd.
 *              Lower MIN_TOTAL_SCORE = more willing to carry in tight situations.
 * balanced   — CARRY_CONFIG defaults.
 * possession — safety first; clearance and crowd avoidance dominate.
 *              Higher MIN_TOTAL_SCORE = only carry when clearly safe.
 */
const BUILD_UP_CARRY: Record<TacticsConfig['build_up'], TeamCarryWeights> = {
  direct: {
    CLEARANCE_WEIGHT:     0.25,
    PROGRESS_WEIGHT:      0.50,
    ANGLE_WEIGHT:         0.15,
    CROWD_PENALTY_WEIGHT: 0.15,
    MIN_TOTAL_SCORE:      0.35,
  },
  balanced: { ...CARRY_WEIGHT_DEFAULTS },
  possession: {
    CLEARANCE_WEIGHT:     0.50,
    PROGRESS_WEIGHT:      0.15,
    ANGLE_WEIGHT:         0.15,
    CROWD_PENALTY_WEIGHT: 0.45,
    MIN_TOTAL_SCORE:      0.55,
  },
};

const TEAM_CARRY_WEIGHTS: Record<TeamId, TeamCarryWeights> = {
  A: { ...CARRY_WEIGHT_DEFAULTS },
  B: { ...CARRY_WEIGHT_DEFAULTS },
};

/** Returns the full carry config for the given team (CARRY_CONFIG + per-team lane weight overrides). */
export function getTeamCarryConfig(team: TeamId): { [K in keyof typeof CARRY_CONFIG]: number } {
  return { ...CARRY_CONFIG, ...TEAM_CARRY_WEIGHTS[team] };
}

// ── Per-team attacking width (driven by width tactic) ────────────────────────

const WIDTH_ATTACK_WIDTH: Record<TacticsConfig['width'], number> = {
  narrow: 0.3,
  normal: 0.6,
  wide:   0.9,
};

const TEAM_ATTACK_WIDTH: Record<TeamId, number> = {
  A: ATTACK_CONFIG.ATTACK_WIDTH,
  B: ATTACK_CONFIG.ATTACK_WIDTH,
};

/** Returns the attacking width multiplier for the given team (0..1). */
export function getTeamAttackWidth(team: TeamId): number {
  return TEAM_ATTACK_WIDTH[team];
}

/** Apply attack-side tactics (build_up, width) to the given team. */
export function applyTeamAttackConfig(team: TeamId, tactics: TacticsConfig): void {
  Object.assign(TEAM_PASS_WEIGHTS[team], BUILD_UP_PASS[tactics.build_up]);
  Object.assign(TEAM_CARRY_WEIGHTS[team], BUILD_UP_CARRY[tactics.build_up]);
  TEAM_ATTACK_WIDTH[team] = WIDTH_ATTACK_WIDTH[tactics.width];
}
