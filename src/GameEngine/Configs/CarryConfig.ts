/**
 * CarryConfig — all tunable weights and thresholds for carry lane evaluation.
 *
 * Edit only here to tune carry behaviour — no weights are hardcoded in
 * DecisionTree.ts or anywhere else in the engine.
 */

export const CARRY_CONFIG = {
  /** Yards ahead along the lane direction used for target crowding check. */
  LOOKAHEAD_DISTANCE: 10,
  /** Radius around the lane target position in which opponents count as crowding. */
  TARGET_CROWD_RADIUS: 8,
  /** Minimum total score a lane must reach for a carry to be chosen over a pass. */
  MIN_TOTAL_SCORE: 0.45,

  // ── Lane base score weights ──────────────────────────────────────────────
  CLEARANCE_WEIGHT:     0.40,
  PROGRESS_WEIGHT:      0.35,
  ANGLE_WEIGHT:         0.15,
  CROWD_PENALTY_WEIGHT: 0.30,

  // ── Player modifier weights ──────────────────────────────────────────────
  ROLE_BIAS_WEIGHT:        0.10,
  SPEED_WEIGHT:            0.10,
  ACCELERATION_WEIGHT:     0.16,
  VISION_WEIGHT:           0.14,

  // ── Pressure thresholds / penalties ─────────────────────────────────────
  HARD_PRESSURE_DISTANCE:   3,   // yards — opponent this close = hard pressure
  MEDIUM_PRESSURE_DISTANCE: 6,   // yards — opponent this close = medium pressure
  HARD_PRESSURE_PENALTY:    0.25,
  MEDIUM_PRESSURE_PENALTY:  0.12,

  // ── Vision modifier ──────────────────────────────────────────────────────
  /** Fraction by which high vision reduces the crowd penalty. */
  VISION_CROWD_REDUCTION: 0.25,

  // ── Clear run on goal ────────────────────────────────────────────────────
  /**
   * Lateral corridor width in yards. An outfield defender within this lateral
   * distance of the carrier — and ahead of them — blocks a clear run on goal.
   * Only the GK is allowed ahead without triggering a block.
   */
  CLEAR_RUN_CORRIDOR: 14,
} as const;
