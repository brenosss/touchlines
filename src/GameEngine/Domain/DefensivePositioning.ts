/**
 * DefensivePositioning — target-position computation for players when their team
 * does NOT have the ball.
 *
 * Influences applied (in order):
 *   1. Formation slot for the defending phase (base anchor)
 *   2. Defensive line height — shift block forward (high line) or back (deep)
 *   3. Block shift — entire defensive shape slides toward the ball's Y
 *   4. Horizontal compactness — squeeze toward pitch centre
 *   5. Lane blocking — nudge toward the corridor between ball and own goal
 *   6. Intent-scored positioning — hold_shape / track_mark / press_holder (only if
 *      the ball holder is this defender's mark and within effective press range:
 *      base `pressRange` + team pressing_style ±4 yds) /
 *      cover_pass_lane / step_into_carry_lane
 *
 * No side effects. No gameState imports (avoids circular deps).
 */

import type { GamePlayer, Formation, TeamId } from '@/GameEngine/types';
import { resolveBasePosition } from '@/GameEngine/FormationSlots';
import { getDefenseConfig, getDefenseTacticKeys } from '@/GameEngine/Configs/DefenseConfig';
import type { DefenseConfigValues } from '@/GameEngine/Configs/DefenseConfig';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';
import { isDebugEnabled } from '@/GameEngine/Suport/DebugLog';
import { gameBus } from '@/GameEngine/Infrastructure/EventBus';
import {
  INTENT_PRESSING_STYLE,
  INTENT_DEFENSIVE_LINE,
  DEFENSIVE_INTENT_CONFIG,
  PRESS_HOLDER_SCORING,
} from '@/GameEngine/Configs/DefensiveIntentConfig';
import { PITCH_LENGTH } from '@/GameEngine/Domain/pitch';
import type { PressingStyle } from '@/types/tacticsTypes';

const PITCH_CENTER_Y = 37;

/** Added to `player.stats.withoutBall.pressRange` from team `pressing_style`. */
const PRESS_RANGE_TACTIC_DELTA_YARDS: Record<PressingStyle, number> = {
  low_block:  -4,
  mid_block:  0,
  high_press: 4,
};

/** Base roster `pressRange` plus team pressing instruction (see DefenseConfig tactic keys). */
export function effectivePressRange(player: GamePlayer): number {
  const base = player.stats.withoutBall.pressRange;
  const { pressingStyle } = getDefenseTacticKeys(player.team);
  return base + PRESS_RANGE_TACTIC_DELTA_YARDS[pressingStyle];
}

/** Last-computed defensive intent per player id — written each tick, read by computeDefensivePosition. */
const _intentCache: Record<number, DefensiveIntent> = {};

/**
 * Ball-relative depth system:
 *
 * DEPTH_OFFSET_BASE  — minimum yards behind the ball (high press / high line)
 * DEPTH_OFFSET_RANGE — extra yards added for the deepest setting
 *   deep   (DLH=0.40): offset ≈ 34 yards behind ball
 *   normal (DLH=0.60): offset ≈ 26 yards behind ball
 *   high   (DLH=0.75): offset ≈ 20 yards behind ball
 */
const DEPTH_OFFSET_BASE  = 10;
const DEPTH_OFFSET_RANGE = 40;
const X_TRACK_WEIGHT     = 0.6;

// Minimum distance to mark before "too far" urgency kicks in
const MARK_FAR_DISTANCE = 15; // yards


// Pass reach: within this distance from holder the mark is a live threat
const MARK_PASS_REACH = 25; // yards

// Front-defender detection thresholds
const FRONT_DEF_LATERAL_LIMIT = 25; // yards — teammate must be within this Y-distance of holder
const FRONT_DEF_DEPTH_LIMIT   = 40; // yards — teammate must be within this X-distance ahead of holder

// ── Exported types ─────────────────────────────────────────────────────────────

export type DefensiveIntent =
  | 'hold_shape'
  | 'track_mark'
  | 'press_holder'
  | 'cover_pass_lane'
  | 'step_into_carry_lane';

// ── Internal context ───────────────────────────────────────────────────────────

interface DefensiveIntentContext {
  player: GamePlayer;
  ballHolder: GamePlayer | null;
  markTarget: GamePlayer | null;
  shapeAnchor: { x: number; y: number };
  cfg: DefenseConfigValues;
  allPlayers: GamePlayer[];
  /** `null` when built without formation (e.g. decision tick). */
  formation: Formation | null;
  ballPos: { x: number; y: number };
  ownGoalX: number;
  distToHolder: number;
  distToMark: number;
  holderThreat: number;
  markThreat: number;
  holderInMyCorridor: boolean;
  canGetGoalSideOfHolder: boolean;
  /**
   * 0..1 — how much goal-side coverage the carrier already faces.
   * Includes this player themselves; rises as more defenders are in front.
   * 0 = no one between carrier and goal → step-in urgency high.
   * 1 = well-covered from the front → urgency drops, switch to track/press.
   */
  frontBlocker: number;
  // Local mark quality signals
  markIsGoalSideDanger: boolean; // mark has gotten goal-side of this defender
  markIsPassReachable: boolean;  // mark is within passing reach of holder
  markDistFactor: number;        // 0..1, rises when defender is too far from mark
  carryLaneUrgency: number;      // 0..1 composite danger of the ball carrier penetrating
  rolePressBias: number;
  roleCarryLaneBias: number;
  roleMarkBias: number;
}

/** Role weights for the five defensive intents (from `roleEngine` / roles data). */
interface DefensiveIntentWeights {
  hold_shape: number;
  track_mark: number;
  press_holder: number;
  cover_pass_lane: number;
  step_into_carry_lane: number;
}

/** Per-intent multipliers from pressing_style and defensive_line tactics. */
interface IntentTacticMult {
  hold_shape: number;
  track_mark: number;
  press_holder: number;
  cover_pass_lane: number;
  step_into_carry_lane: number;
}

// Defenders pick first, then midfielders, then forwards.
const MARK_ROLE_PRIORITY: Record<string, number> = {
  Defender: 0, Midfielder: 1, Forward: 2,
};

/**
 * Greedy 1:1 mark assignment for a defending team.
 *
 * Defenders pick in defensive-role order (CBs first, then fullbacks, then mids).
 * Each defender is assigned their nearest unassigned opponent.
 * This prevents CBs from being dragged across the pitch to mark the opposing
 * team's deep defenders — CBs stay near their natural zone and claim whoever
 * is closest to them there, leaving the attacking players for the mids.
 */
export function assignMarkTargets(
  allPlayers: GamePlayer[],
  defendingTeam: TeamId,
): Map<number, number> {
  const defenders = allPlayers.filter(p => p.team === defendingTeam && p.role !== 'GK');
  const opponents = allPlayers.filter(p => p.team !== defendingTeam && p.role !== 'GK');

  if (defenders.length === 0 || opponents.length === 0) return new Map();

  // Sort defenders by main-role priority so back-line picks before mids/forwards
  const sortedDefenders = [...defenders].sort((a, b) => {
    const pa = MARK_ROLE_PRIORITY[a.mainRole] ?? 9;
    const pb = MARK_ROLE_PRIORITY[b.mainRole] ?? 9;
    return pa - pb;
  });

  const assignments = new Map<number, number>();
  const assignedOpps = new Set<number>();

  for (const def of sortedDefenders) {
    // Assign this defender to their nearest unassigned opponent
    let bestOppId = -1;
    let bestDist2 = Infinity;
    for (const opp of opponents) {
      if (assignedOpps.has(opp.id)) continue;
      const dx = def.x - opp.x;
      const dy = def.y - opp.y;
      const dist2 = dx * dx + dy * dy;
      if (dist2 < bestDist2) {
        bestDist2 = dist2;
        bestOppId = opp.id;
      }
    }

    if (bestOppId !== -1) {
      assignments.set(def.id, bestOppId);
      assignedOpps.add(bestOppId);
    }
  }

  return assignments;
}

// ── Phase 1: Shape Anchor ──────────────────────────────────────────────────────

/**
 * Compute the raw defensive shape anchor for a player — formation slot + block
 * shift + compactness + lane blocking. Returns un-clamped raw coordinates.
 */
export function computeDefensiveShapeAnchor(
  player: GamePlayer,
  ballPos: { x: number; y: number },
  formation: Formation,
  cfg: DefenseConfigValues,
): { x: number; y: number } {
  const base = resolveBasePosition(player.slotIndex, player.attackDir, formation, 'defending');
  const { ballSupportScale } = player;

  let rawX = base.x;

  // ── X: defensive line tracks the ball depth ─────────────────────────────
  if (player.role !== 'GK') {
    const depthOffset = (1.0 - cfg.DEFENSIVE_LINE_HEIGHT) * DEPTH_OFFSET_RANGE + DEPTH_OFFSET_BASE;
    const ballLineX   = ballPos.x - player.attackDir * depthOffset;
    rawX += (ballLineX - rawX) * X_TRACK_WEIGHT * ballSupportScale;
  }

  // ── Y: block shifts laterally with ball ─────────────────────────────────
  const blockShiftY = (ballPos.y - base.y)
    * ballSupportScale
    * cfg.BLOCK_SHIFT_WEIGHT
    * 0.15;
  let rawY = base.y + blockShiftY;

  // ── Y: horizontal compactness — squeeze toward pitch center ─────────────
  rawY += (PITCH_CENTER_Y - rawY) * cfg.HORIZONTAL_COMPACTNESS * 0.12;

  // ── X: lane blocking — nudge toward space between ball and own goal ─────
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;
  const ballSide = ballPos.x - ownGoalX;
  if (Math.abs(ballSide) > 0.1) {
    const laneTarget = ownGoalX + ballSide * 0.7;
    rawX += (laneTarget - rawX) * cfg.LANE_BLOCK_WEIGHT * 0.15;
  }

  return { x: rawX, y: rawY };
}

// ── Phase 2: Track/Mark Target ─────────────────────────────────────────────────

/**
 * Compute the blended mark + lane-cut target when the player is tracking a
 * marked opponent.
 *
 * Changes vs original:
 * - Non-linear threat curve so medium threat engages defenders earlier.
 * - Extra pull when defender is too far from mark (urgency to close).
 */
export function computeTrackMarkTarget(
  shapeAnchor: { x: number; y: number },
  player: GamePlayer,
  ballHolder: GamePlayer,
  markTarget: GamePlayer,
  cfg: DefenseConfigValues,
): { x: number; y: number; threat: number; pull: number } {
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;
  const distFromOwnGoal = Math.abs(markTarget.x - ownGoalX);
  const threat = Math.max(0, 1 - distFromOwnGoal / cfg.THREAT_HORIZON);

  // Non-linear curve: more response at medium threat, less waiting for full danger.
  // threat=0.3 → curved≈0.41; threat=0.5 → curved≈0.65; threat=0.7 → curved≈0.84
  const threatCurved = 1 - Math.pow(1 - threat, 1.5);

  const laneT = cfg.MARK_LANE_T_FAR + (cfg.MARK_LANE_T_CLOSE - cfg.MARK_LANE_T_FAR) * threatCurved;
  const laneX = ballHolder.x + (markTarget.x - ballHolder.x) * laneT;
  const laneY = ballHolder.y + (markTarget.y - ballHolder.y) * laneT;

  const targetX = markTarget.x + (laneX - markTarget.x) * threat;
  const targetY = markTarget.y + (laneY - markTarget.y) * threat;

  let pull = cfg.MARK_PULL_MIN + (cfg.MARK_PULL_MAX - cfg.MARK_PULL_MIN) * threatCurved;

  // Urgency boost when defender has drifted too far from their mark
  const markDist = Math.hypot(markTarget.x - player.x, markTarget.y - player.y);
  if (markDist > MARK_FAR_DISTANCE) {
    pull = Math.min(cfg.MARK_PULL_MAX, pull * 1.3);
  }

  const rawX = shapeAnchor.x + (targetX - shapeAnchor.x) * pull;
  const rawY = shapeAnchor.y + (targetY - shapeAnchor.y) * pull;

  return { x: rawX, y: rawY, threat, pull };
}

// ── Phase 7: Carry Lane Intercept ──────────────────────────────────────────────

function computeCarryLaneIntercept(
  player: GamePlayer,
  ballHolder: GamePlayer,
  ownGoalX: number,
  lookahead: number,
): { x: number; y: number } {
  const goalDx = ownGoalX - ballHolder.x;
  const dist = Math.abs(goalDx);
  if (dist < 0.01) return { x: ballHolder.x, y: ballHolder.y };

  const ndx = goalDx / dist;

  // Project lookahead yards along the carry path toward own goal
  const projX = ballHolder.x + ndx * lookahead;
  const projY = ballHolder.y; // central carry assumed

  // Blend 70% projected point, 30% player's Y to avoid lateral extremes
  return {
    x: projX,
    y: projY * 0.7 + player.y * 0.3,
  };
}

// ── Phase 8a: Pass Lane Cover Target ──────────────────────────────────────────

/**
 * Compute a pass-lane screening position — genuinely in the passing corridor,
 * not just a minor shape drift.
 *
 * Changes vs original:
 * - LANE_T raised from MARK_LANE_T_FAR (0.30) to 0.45 — closer to the mark
 * - Pull raised from MARK_PULL_MIN (0.30) to ~0.51 — actually screens the lane
 */
function computePassLaneCoverTarget(
  shapeAnchor: { x: number; y: number },
  ballHolder: GamePlayer,
  markTarget: GamePlayer,
  cfg: DefenseConfigValues,
): { x: number; y: number } {
  // 45% along ball→mark line — in the interceptable zone between holder and mark
  const LANE_T = 0.45;
  const laneX = ballHolder.x + (markTarget.x - ballHolder.x) * LANE_T;
  const laneY = ballHolder.y + (markTarget.y - ballHolder.y) * LANE_T;

  // Intermediate pull — enough to actually screen, not so much that shape breaks
  const pull = cfg.MARK_PULL_MIN + (cfg.MARK_PULL_MAX - cfg.MARK_PULL_MIN) * 0.35; // ≈ 0.51
  return {
    x: shapeAnchor.x + (laneX - shapeAnchor.x) * pull,
    y: shapeAnchor.y + (laneY - shapeAnchor.y) * pull,
  };
}

// ── Context helpers ─────────────────────────────────────────────────────────────

/**
 * How much front coverage the ball carrier already faces from teammates (0..1).
 * Does NOT include the player themselves — this measures "are other defenders
 * already covering the run?" driving urgency for this player to step in.
 *
 * The transition "I've already arrived → switch to track/press" is handled
 * separately via `selfIsGoalSide` in the scorer.
 *
 * 0   = no teammates in front → carrier has a free run.
 * 0.5 = one teammate in front → partial coverage.
 * 1   = two or more teammates in front → well-covered.
 */
function computeFrontBlocker(
  player: GamePlayer,
  ballHolder: GamePlayer,
  allPlayers: GamePlayer[],
): number {
  const count = allPlayers.filter(p => {
    if (p.team !== player.team) return false;
    if (p.role === 'GK') return false;
    if (p.id === player.id) return false; // exclude self — use selfIsGoalSide for that

    const isGoalSide = player.attackDir === 1
      ? p.x < ballHolder.x
      : p.x > ballHolder.x;
    if (!isGoalSide) return false;

    const lateralDist = Math.abs(p.y - ballHolder.y);
    if (lateralDist > FRONT_DEF_LATERAL_LIMIT) return false;

    const depth = Math.abs(p.x - ballHolder.x);
    if (depth > FRONT_DEF_DEPTH_LIMIT) return false;

    return true;
  }).length;

  // 0 teammates → 0, 1 → 0.5, 2+ → 1.0
  return Math.min(1, count / 2);
}

/**
 * Composite carry-lane urgency signal.
 * 0 = holder is no real immediate threat for this defender.
 * 1 = full emergency — step into carry lane, abandon mark tracking.
 *
 * `frontBlocker` (0..1, teammates only) reduces urgency when others are
 * already covering the run. The self-transition (I've arrived goal-side)
 * is handled directly inside scoreStepIntoCarryLaneIntent via selfIsGoalSide.
 */
function computeCarryLaneUrgency(
  holderThreat: number,
  holderInMyCorridor: boolean,
  frontBlocker: number,
  canGetGoalSideOfHolder: boolean,
): number {
  let urgency = holderThreat * 0.35;
  if (holderInMyCorridor) urgency += 0.25;
  // Inversely proportional to front coverage: 0 blockers → full +0.70; fully covered → 0.
  urgency += (1 - frontBlocker) * 0.70;
  if (canGetGoalSideOfHolder) urgency += 0.10;
  return Math.min(1, urgency);
}

// ── Phase 3: Intent Context Builder ───────────────────────────────────────────

function buildDefensiveIntentContext(
  player: GamePlayer,
  ballHolder: GamePlayer | null,
  markTarget: GamePlayer | null,
  allPlayers: GamePlayer[],
  formation: Formation | null,
  ballPos: { x: number; y: number },
  cfg: DefenseConfigValues,
): DefensiveIntentContext {
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;
  const shapeAnchor = formation
    ? computeDefensiveShapeAnchor(player, ballPos, formation, cfg)
    : { x: player.x, y: player.y };

  const distToHolder = ballHolder
    ? Math.hypot(ballHolder.x - player.x, ballHolder.y - player.y)
    : Infinity;
  const distToMark = markTarget
    ? Math.hypot(markTarget.x - player.x, markTarget.y - player.y)
    : Infinity;

  const holderThreat = ballHolder
    ? Math.max(0, 1 - Math.abs(ballHolder.x - ownGoalX) / cfg.THREAT_HORIZON)
    : 0;
  const markThreat = markTarget
    ? Math.max(0, 1 - Math.abs(markTarget.x - ownGoalX) / cfg.THREAT_HORIZON)
    : 0;

  const holderInMyCorridor = ballHolder != null
    && Math.abs(ballHolder.y - player.y) < DEFENSIVE_INTENT_CONFIG.CORRIDOR_HALF_WIDTH;

  const canGetGoalSideOfHolder = ballHolder != null && (
    player.attackDir === 1
      ? player.x <= ballHolder.x
      : player.x >= ballHolder.x
  );

  const frontBlocker = ballHolder != null
    ? computeFrontBlocker(player, ballHolder, allPlayers)
    : 0;

  // Mark is goal-side of defender — mark has gotten behind (dangerous)
  const markIsGoalSideDanger = markTarget != null && (
    player.attackDir === 1
      ? markTarget.x < player.x  // own goal at x=0, mark is closer to it than defender
      : markTarget.x > player.x  // own goal at x=115, mark is closer to it than defender
  );

  // Mark is within passing reach of holder — live threat
  const markIsPassReachable = markTarget != null && ballHolder != null
    && Math.hypot(markTarget.x - ballHolder.x, markTarget.y - ballHolder.y) < MARK_PASS_REACH;

  // 0..1: rises when defender has drifted too far from mark
  const markDistFactor = markTarget != null && isFinite(distToMark)
    ? Math.min(1, Math.max(0, (distToMark - MARK_FAR_DISTANCE) / 20))
    : 0;

  const carryLaneUrgency = computeCarryLaneUrgency(
    holderThreat,
    holderInMyCorridor,
    frontBlocker,
    canGetGoalSideOfHolder,
  );

  const roleWeights = roleEngine(player.role).defensiveIntentWeights;

  return {
    player,
    ballHolder,
    markTarget,
    shapeAnchor,
    cfg,
    allPlayers,
    formation,
    ballPos,
    ownGoalX,
    distToHolder,
    distToMark,
    holderThreat,
    markThreat,
    holderInMyCorridor,
    canGetGoalSideOfHolder,
    frontBlocker,
    markIsGoalSideDanger,
    markIsPassReachable,
    markDistFactor,
    carryLaneUrgency,
    rolePressBias:     roleWeights.press_holder,
    roleCarryLaneBias: roleWeights.step_into_carry_lane,
    roleMarkBias:      roleWeights.track_mark,
  };
}

// ── Phase 5: Intent scores (one function per intent) ───────────────────────────

/** Structural fallback — wins when no direct local threat demands more. */
function scoreHoldShapeIntent(
  ctx: DefensiveIntentContext,
  w: DefensiveIntentWeights,
  press: IntentTacticMult,
  line: IntentTacticMult,
): number {
  let s = w.hold_shape * press.hold_shape * line.hold_shape;
  if (ctx.holderThreat < 0.25) s *= 1.15;
  if (ctx.markTarget) {
    // Mark closer to our goal → care less about generic shape (track/press/cover win).
    const nearGoalFactor = Math.max(0.35, 1 - ctx.markThreat * 0.65);
    s *= nearGoalFactor;
  }
  if (ctx.holderInMyCorridor && ctx.distToHolder < 20) s *= 0.75;
  return s;
}

/** Stay connected to mark while preserving structure. */
function scoreTrackMarkIntent(
  ctx: DefensiveIntentContext,
  w: DefensiveIntentWeights,
  press: IntentTacticMult,
  line: IntentTacticMult,
): number {
  let s = w.track_mark * press.track_mark * line.track_mark;
  s *= (0.60 + ctx.markThreat * 0.40);
  if (ctx.markDistFactor > 0) s *= (1 + ctx.markDistFactor * 0.5);
  if (ctx.markIsGoalSideDanger) s *= 1.20;
  if (ctx.markIsPassReachable) s *= 1.15;
  if (!ctx.markTarget) s *= 0.2;
  s *= Math.max(0.5, 1 - ctx.carryLaneUrgency * 0.35);
  return s;
}

/** Only when our mark has the ball and within effective press range. */
function scorePressHolderIntent(
  ctx: DefensiveIntentContext,
  w: DefensiveIntentWeights,
  press: IntentTacticMult,
  line: IntentTacticMult,
  pressRangeYds: number,
  holderIsMyMark: boolean,
): number {
  let s = w.press_holder * press.press_holder * line.press_holder;
  if (!ctx.ballHolder || !holderIsMyMark) return 0;
  if (ctx.distToHolder > pressRangeYds) return 0;

  const { DISTANCE_AT_EDGE, DISTANCE_ON_HOLDER, INTENT_SCALE } = PRESS_HOLDER_SCORING;
  const r = Math.max(pressRangeYds, 1e-6);
  const edgeToHolderT = ctx.distToHolder / r;
  const distanceFactor =
    DISTANCE_AT_EDGE + (DISTANCE_ON_HOLDER - DISTANCE_AT_EDGE) * (1 - edgeToHolderT);
  s *= distanceFactor;
  s *= (0.25 + ctx.holderThreat * 0.75);
  s *= INTENT_SCALE;
  return s;
}

/** Screen the ball→mark lane without fully breaking shape. */
function scoreCoverPassLaneIntent(
  ctx: DefensiveIntentContext,
  w: DefensiveIntentWeights,
  press: IntentTacticMult,
  line: IntentTacticMult,
): number {
  let s = w.cover_pass_lane * press.cover_pass_lane * line.cover_pass_lane;
  s *= (0.3 + ctx.holderThreat * 0.4 + ctx.markThreat * 0.3);
  if (!ctx.markTarget) s *= 0.3;
  // Suppress lane-cover when carrier is already well-covered from the front.
  s *= Math.max(0.3, 1 - ctx.frontBlocker * 0.7);
  return s;
}

/** Step in to block a dangerous carry when corridor threat dominates. */
function scoreStepIntoCarryLaneIntent(
  ctx: DefensiveIntentContext,
  w: DefensiveIntentWeights,
  press: IntentTacticMult,
  line: IntentTacticMult,
): { score: number; carryLaneBonus: number } {
  if (!ctx.canGetGoalSideOfHolder) {
    return { score: 0, carryLaneBonus: 0 };
  }

  let s = w.step_into_carry_lane * press.step_into_carry_lane * line.step_into_carry_lane;

  // Two dominant signals:
  s *= (0.10 + ctx.holderThreat * 0.90);
  s *= Math.max(0.10, 1 - ctx.frontBlocker * 0.90);

  if (!ctx.holderInMyCorridor) s *= 0.4;

  // Continuous "already blocking" suppression: if I'm goal-side of the carrier,
  // scale down proportionally to how directly I'm in their path.
  if (ctx.ballHolder) {
    const { player } = ctx;
    const goalSide = player.attackDir === 1
      ? player.x < ctx.ballHolder.x
      : player.x > ctx.ballHolder.x;
    if (goalSide) {
      const lateralDist = Math.abs(player.y - ctx.ballHolder.y);
      const corridorW = DEFENSIVE_INTENT_CONFIG.CORRIDOR_HALF_WIDTH;
      // 1.0 when right on the carrier's line, 0 at corridor edge or beyond
      const blockingAmount = Math.max(0, 1 - lateralDist / corridorW);
      s *= (1 - blockingAmount * 0.85);
    }
  }

  const carryLaneBonus = 0.4;
  s *= 1.4;
  return { score: s, carryLaneBonus };
}

function selectDefensiveIntent(ctx: DefensiveIntentContext): {
  intent: DefensiveIntent;
  scores: Record<DefensiveIntent, number>;
  carryLaneBonus: number;
} {
  const tacticKeys = getDefenseTacticKeys(ctx.player.team);
  const pressMult  = INTENT_PRESSING_STYLE[tacticKeys.pressingStyle];
  const lineMult   = INTENT_DEFENSIVE_LINE[tacticKeys.defensiveLine];

  const pressRangeYds = effectivePressRange(ctx.player);
  const holderIsMyMark =
    ctx.ballHolder != null
    && ctx.markTarget != null
    && ctx.ballHolder.id === ctx.markTarget.id;

  const w = roleEngine(ctx.player.role).defensiveIntentWeights;

  const holdShapeScore = scoreHoldShapeIntent(ctx, w, pressMult, lineMult);
  const trackMarkScore = scoreTrackMarkIntent(ctx, w, pressMult, lineMult);
  const pressHolderScore = scorePressHolderIntent(ctx, w, pressMult, lineMult, pressRangeYds, holderIsMyMark);
  const coverPassLaneScore = scoreCoverPassLaneIntent(ctx, w, pressMult, lineMult);
  const { score: stepIntoCarryLaneScore, carryLaneBonus } = scoreStepIntoCarryLaneIntent(ctx, w, pressMult, lineMult);

  const scores: Record<DefensiveIntent, number> = {
    hold_shape:           holdShapeScore,
    track_mark:           trackMarkScore,
    press_holder:         pressHolderScore,
    cover_pass_lane:      coverPassLaneScore,
    step_into_carry_lane: stepIntoCarryLaneScore,
  };

  // Tie-breaking priority (first checked wins on equal score):
  //   press_holder > step_into_carry_lane > track_mark > cover_pass_lane > hold_shape
  // This ensures track_mark beats hold_shape on ties, not the other way around.
  let best: DefensiveIntent = 'hold_shape';
  let bestScore = -Infinity;
  const order: DefensiveIntent[] = [
    'press_holder',
    'step_into_carry_lane',
    'track_mark',
    'cover_pass_lane',
    'hold_shape',
  ];
  for (const intent of order) {
    if (scores[intent] > bestScore) {
      bestScore = scores[intent];
      best = intent;
    }
  }
  return { intent: best, scores, carryLaneBonus };
}

// ── Defensive decision — mirrors evaluateOffBall() pattern ────────────────────
//
// Called from DecisionTree.decide() for every defending player not in tackle
// range. Scores the five intents, writes the winner to _intentCache (for
// computeDefensivePosition to read), and returns the matching PlayerDecision.

export function evaluateDefensiveDecision(
  player: GamePlayer,
  ballHolder: GamePlayer,
  allPlayers: GamePlayer[],
): import('@/GameEngine/Domain/DecisionTree').PlayerDecision {
  const cfg = getDefenseConfig(player.team);

  const markAssignments = assignMarkTargets(allPlayers, player.team);
  const markTargetId    = markAssignments.get(player.id);
  const markTarget      = markTargetId !== undefined
    ? allPlayers.find(p => p.id === markTargetId) ?? null
    : null;

  // Decision phase has no formation here — stub shape anchor (same as before).
  const ctx = buildDefensiveIntentContext(
    player,
    ballHolder,
    markTarget,
    allPlayers,
    null,
    { x: ballHolder.x, y: ballHolder.y },
    cfg,
  );

  const { intent, scores, carryLaneBonus } = selectDefensiveIntent(ctx);

  // Cache intent — computeDefensivePosition reads this to position the player.
  _intentCache[player.id] = intent;

  if (isDebugEnabled()) {
    gameBus.emit('defensiveScores', {
      playerId:     player.id,
      playerName:   player.name,
      chosenIntent: intent,
      scores,
      holderThreat: ctx.holderThreat,
      markThreat:   ctx.markThreat,
      carryLaneBonus,
    });
  }

  switch (intent) {
    case 'press_holder':
      return { type: 'press', targetId: ballHolder.id };
    case 'track_mark':
      return { type: 'track_mark', markTargetId: markTargetId ?? -1 };
    case 'hold_shape':
      return { type: 'hold_shape' };
    case 'cover_pass_lane':
      return { type: 'cover_pass_lane' };
    case 'step_into_carry_lane':
      return { type: 'step_into_carry_lane' };
  }
}

// ── Main exported function ─────────────────────────────────────────────────────

export function computeDefensivePosition(
  player: GamePlayer,
  ballPos: { x: number; y: number },
  allPlayers: GamePlayer[],
  formation: Formation,
  ballHolderId: number,
  playerDecision: string | undefined,
  markTargetId: number | undefined,
): { x: number; y: number } {
  const { bounds } = player;
  const cfg      = getDefenseConfig(player.team);
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;

  // Tackle path: keep shape anchor (tackle movement handled by gameState)
  if (playerDecision === 'tackle') {
    const anchor = computeDefensiveShapeAnchor(player, ballPos, formation, cfg);
    return {
      x: Math.max(bounds.minX, Math.min(bounds.maxX, anchor.x)),
      y: Math.max(bounds.minY, Math.min(bounds.maxY, anchor.y)),
    };
  }

  // Intent was already decided (and cached) in evaluateDefensiveDecision()
  // during the decision phase — we just read it here for positioning.
  const intent      = _intentCache[player.id] ?? 'hold_shape';
  const shapeAnchor = computeDefensiveShapeAnchor(player, ballPos, formation, cfg);

  const ballHolder = allPlayers.find(p => p.id === ballHolderId) ?? null;
  const markTarget = markTargetId !== undefined
    ? allPlayers.find(p => p.id === markTargetId) ?? null
    : null;

  let rawX = shapeAnchor.x;
  let rawY = shapeAnchor.y;

  if (intent === 'track_mark' && ballHolder && markTarget) {
    const result = computeTrackMarkTarget(shapeAnchor, player, ballHolder, markTarget, cfg);
    rawX = result.x;
    rawY = result.y;
  }

  if (intent === 'step_into_carry_lane' && ballHolder) {
    const intercept = computeCarryLaneIntercept(
      player, ballHolder, ownGoalX,
      DEFENSIVE_INTENT_CONFIG.CARRY_LANE_LOOKAHEAD,
    );
    rawX = intercept.x;
    rawY = intercept.y;
  }

  if (intent === 'cover_pass_lane' && ballHolder && markTarget) {
    const result = computePassLaneCoverTarget(shapeAnchor, ballHolder, markTarget, cfg);
    rawX = result.x;
    rawY = result.y;
  }

  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, rawX)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, rawY)),
  };
}
