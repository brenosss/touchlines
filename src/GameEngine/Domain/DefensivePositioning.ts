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
 *   6. Intent-scored positioning — hold_shape / track_mark / press_holder /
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
} from '@/GameEngine/Configs/DefensiveIntentConfig';

const PITCH_LENGTH   = 115;
const PITCH_CENTER_Y = 37;

/** Last-computed defensive intent per player id — written each tick, read by computeDefensivePosition. */
const _intentCache: Record<number, DefensiveIntent> = {};

/**
 * Ball-relative depth system:
 *
 * Instead of a static offset from the formation anchor, the defensive line
 * tracks the ball on the X-axis and sits a configurable distance behind it.
 *
 * DEPTH_OFFSET_BASE  — minimum yards behind the ball (high press / high line)
 * DEPTH_OFFSET_RANGE — extra yards added for the deepest setting
 *   deep   (DLH=0.40): offset = 0.60*RANGE + BASE  ≈ 34 yards behind ball
 *   normal (DLH=0.60): offset = 0.40*RANGE + BASE  ≈ 26 yards behind ball
 *   high   (DLH=0.75): offset = 0.25*RANGE + BASE  ≈ 20 yards behind ball
 *
 * X_TRACK_WEIGHT controls how quickly the block tracks the ball depth.
 * At 0.6: 60 % ball-relative, 40 % formation anchor — reactive but stable.
 */
const DEPTH_OFFSET_BASE  = 10;
const DEPTH_OFFSET_RANGE = 40;
const X_TRACK_WEIGHT     = 0.6;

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
  formation: Formation;
  ballPos: { x: number; y: number };
  ownGoalX: number;
  distToHolder: number;
  distToMark: number;
  holderThreat: number;
  markThreat: number;
  holderInMyCorridor: boolean;
  canGetGoalSideOfHolder: boolean;
  holderHasBeatenFrontDefender: boolean;
  rolePressBias: number;
  roleCarryLaneBias: number;
  roleMarkBias: number;
}

/**
 * Greedy 1:1 mark assignment for a defending team.
 * Each defender gets at most one opponent, each opponent at most one marker.
 * Uses distance² + slot-index affinity (CBs→STs, FBs→wingers, CMs→CMs).
 * Defenders without a match (more defenders than attackers) get no target.
 */
export function assignMarkTargets(
  allPlayers: GamePlayer[],
  defendingTeam: TeamId,
): Map<number, number> {
  const defenders = allPlayers.filter(p => p.team === defendingTeam && p.role !== 'GK');
  const opponents = allPlayers.filter(p => p.team !== defendingTeam && p.role !== 'GK');

  const pairs: { defId: number; oppId: number; score: number }[] = [];
  for (const def of defenders) {
    for (const opp of opponents) {
      const dx = opp.x - def.x;
      const dy = opp.y - def.y;
      const dist = dx * dx + dy * dy;
      const roleBias = Math.abs(opp.slotIndex - def.slotIndex) * 5;
      pairs.push({ defId: def.id, oppId: opp.id, score: dist + roleBias });
    }
  }

  pairs.sort((a, b) => a.score - b.score);

  const assignments = new Map<number, number>();
  const assignedDefs = new Set<number>();
  const assignedOpps = new Set<number>();

  for (const { defId, oppId } of pairs) {
    if (assignedDefs.has(defId) || assignedOpps.has(oppId)) continue;
    assignments.set(defId, oppId);
    assignedDefs.add(defId);
    assignedOpps.add(oppId);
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
  // Scale by ballSupportScale so back-line defenders (CB=0.20) hold their
  // formation depth while midfielders/forwards (CM=0.35, ST=0.50) compress
  // more aggressively toward the ball's X.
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
 * marked opponent. Takes the pre-computed shape anchor as input.
 * Returns the blended position plus diagnostic values.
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

  const laneT = cfg.MARK_LANE_T_FAR + (cfg.MARK_LANE_T_CLOSE - cfg.MARK_LANE_T_FAR) * threat;
  const laneX = ballHolder.x + (markTarget.x - ballHolder.x) * laneT;
  const laneY = ballHolder.y + (markTarget.y - ballHolder.y) * laneT;

  const targetX = markTarget.x + (laneX - markTarget.x) * threat;
  const targetY = markTarget.y + (laneY - markTarget.y) * threat;

  const pull = cfg.MARK_PULL_MIN + (cfg.MARK_PULL_MAX - cfg.MARK_PULL_MIN) * threat;
  const rawX = shapeAnchor.x + (targetX - shapeAnchor.x) * pull;
  const rawY = shapeAnchor.y + (targetY - shapeAnchor.y) * pull;

  return { x: rawX, y: rawY, threat, pull };
}

// ── Phase 3: Intent Context Builder ───────────────────────────────────────────

function buildDefensiveIntentContext(
  player: GamePlayer,
  ballHolder: GamePlayer | null,
  markTarget: GamePlayer | null,
  allPlayers: GamePlayer[],
  formation: Formation,
  ballPos: { x: number; y: number },
  cfg: DefenseConfigValues,
): DefensiveIntentContext {
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;
  const shapeAnchor = computeDefensiveShapeAnchor(player, ballPos, formation, cfg);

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

  // canGetGoalSideOfHolder: true if player's X is between ownGoalX and holder's X
  const canGetGoalSideOfHolder = ballHolder != null && (
    player.attackDir === 1
      ? player.x <= ballHolder.x   // team A: own goal at x=0, goal-side means lower x
      : player.x >= ballHolder.x   // team B: own goal at x=115, goal-side means higher x
  );

  // holderHasBeatenFrontDefender: true when no teammate (non-GK, non-self) is goal-side of holder
  let holderHasBeatenFrontDefender = false;
  if (ballHolder) {
    const frontDefenderExists = allPlayers.some(p => {
      if (p.team !== player.team) return false;
      if (p.role === 'GK') return false;
      if (p.id === player.id) return false;
      if (p.ballSupportScale >= 0.25) return false;
      // goal-side means for team A: teammate.x < ballHolder.x; for team B: teammate.x > ballHolder.x
      return player.attackDir === 1
        ? p.x < ballHolder.x
        : p.x > ballHolder.x;
    });
    holderHasBeatenFrontDefender = !frontDefenderExists;
  }

  const roleWeights = roleEngine(player.role).defensiveIntentWeights;
  const rolePressBias = roleWeights.press_holder;
  const roleCarryLaneBias = roleWeights.step_into_carry_lane;
  const roleMarkBias = roleWeights.track_mark;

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
    holderHasBeatenFrontDefender,
    rolePressBias,
    roleCarryLaneBias,
    roleMarkBias,
  };
}

// ── Phase 7: Carry Lane Intercept ──────────────────────────────────────────────

function computeCarryLaneIntercept(
  player: GamePlayer,
  ballHolder: GamePlayer,
  ownGoalX: number,
  lookahead: number,
): { x: number; y: number } {
  // Project holder's trajectory toward own goal
  const goalDx = ownGoalX - ballHolder.x;
  const goalDy = 0; // central carry assumed (straight toward goal on X axis)
  const dist = Math.abs(goalDx);
  if (dist < 0.01) return { x: ballHolder.x, y: ballHolder.y };

  const ndx = goalDx / dist;
  const ndy = goalDy / dist;

  // Point lookahead yards along that direction
  const projX = ballHolder.x + ndx * lookahead;
  const projY = ballHolder.y + ndy * lookahead;

  // Blend 70% projected point, 30% player's Y to avoid lateral extremes
  return {
    x: projX,
    y: projY * 0.7 + player.y * 0.3,
  };
}

// ── Phase 8a: Pass Lane Cover Target ──────────────────────────────────────────

function computePassLaneCoverTarget(
  shapeAnchor: { x: number; y: number },
  player: GamePlayer,
  ballHolder: GamePlayer,
  markTarget: GamePlayer,
  cfg: DefenseConfigValues,
): { x: number; y: number } {
  // Position at MARK_LANE_T_FAR along the ball→mark lane, blended from shape anchor
  const laneX = ballHolder.x + (markTarget.x - ballHolder.x) * cfg.MARK_LANE_T_FAR;
  const laneY = ballHolder.y + (markTarget.y - ballHolder.y) * cfg.MARK_LANE_T_FAR;
  const pull  = cfg.MARK_PULL_MIN;
  return {
    x: shapeAnchor.x + (laneX - shapeAnchor.x) * pull,
    y: shapeAnchor.y + (laneY - shapeAnchor.y) * pull,
  };
}

// ── Phase 5: Intent Selection ──────────────────────────────────────────────────

function selectDefensiveIntent(ctx: DefensiveIntentContext): {
  intent: DefensiveIntent;
  scores: Record<DefensiveIntent, number>;
  carryLaneBonus: number;
} {
  const tacticKeys = getDefenseTacticKeys(ctx.player.team);
  const pressMult  = INTENT_PRESSING_STYLE[tacticKeys.pressingStyle];
  const lineMult   = INTENT_DEFENSIVE_LINE[tacticKeys.defensiveLine];

  const roleWeights = roleEngine(ctx.player.role).defensiveIntentWeights;

  // ── hold_shape ────────────────────────────────────────────────
  let holdShapeScore = roleWeights.hold_shape * pressMult.hold_shape * lineMult.hold_shape;
  holdShapeScore *= (1.0 + (1.0 - ctx.holderThreat) * 0.5);
  if (ctx.holderInMyCorridor && ctx.distToHolder < 15) holdShapeScore *= 0.6;

  // ── track_mark ────────────────────────────────────────────────
  let trackMarkScore = roleWeights.track_mark * pressMult.track_mark * lineMult.track_mark;
  trackMarkScore *= (0.5 + ctx.markThreat * 0.5);
  if (!ctx.markTarget) trackMarkScore *= 0.2;

  // ── press_holder ──────────────────────────────────────────────
  let pressHolderScore = roleWeights.press_holder * pressMult.press_holder * lineMult.press_holder;
  if (ctx.ballHolder) {
    const wb = ctx.player.stats.withoutBall;
    const accelBonus = wb.acceleration * ctx.cfg.PRESS_ACCEL_RANGE_BONUS;
    const defenders = ctx.allPlayers.filter(p => p.team === ctx.player.team && p.role !== 'GK');
    const rank = [...defenders]
      .sort((a, b) => {
        const da = Math.hypot(ctx.ballHolder!.x - a.x, ctx.ballHolder!.y - a.y);
        const db = Math.hypot(ctx.ballHolder!.x - b.x, ctx.ballHolder!.y - b.y);
        return da - db;
      })
      .findIndex(p => p.id === ctx.player.id);
    const maxPressRange = rank === 0
      ? wb.pressRange + accelBonus
      : rank === 1
        ? 20 * ctx.cfg.PRESS_INTENSITY + accelBonus * 0.5
        : 0;
    if (maxPressRange <= 0 || ctx.distToHolder > maxPressRange) {
      pressHolderScore *= 0.05;
    } else {
      pressHolderScore *= (1.0 - ctx.distToHolder / maxPressRange);
    }
    pressHolderScore *= (0.5 + ctx.holderThreat * 0.5);
  } else {
    pressHolderScore = 0;
  }

  // ── cover_pass_lane ───────────────────────────────────────────
  let coverPassLaneScore = roleWeights.cover_pass_lane
    * pressMult.cover_pass_lane
    * lineMult.cover_pass_lane;
  coverPassLaneScore *= (0.3 + ctx.holderThreat * 0.4 + ctx.markThreat * 0.3);
  if (!ctx.markTarget) coverPassLaneScore *= 0.3;
  if (ctx.holderHasBeatenFrontDefender) coverPassLaneScore *= 0.5;

  // ── step_into_carry_lane ──────────────────────────────────────
  let stepIntoCarryLaneScore = roleWeights.step_into_carry_lane
    * pressMult.step_into_carry_lane
    * lineMult.step_into_carry_lane;
  if (!ctx.holderInMyCorridor) stepIntoCarryLaneScore *= 0.2;
  if (!ctx.holderHasBeatenFrontDefender) stepIntoCarryLaneScore *= 0.3;
  stepIntoCarryLaneScore *= (0.3 + ctx.holderThreat * 0.7);
  const carryLaneBonus = ctx.canGetGoalSideOfHolder ? 0.4 : 0;
  if (ctx.canGetGoalSideOfHolder) stepIntoCarryLaneScore *= 1.4;

  const scores: Record<DefensiveIntent, number> = {
    hold_shape:           holdShapeScore,
    track_mark:           trackMarkScore,
    press_holder:         pressHolderScore,
    cover_pass_lane:      coverPassLaneScore,
    step_into_carry_lane: stepIntoCarryLaneScore,
  };

  // Pick best — track_mark wins ties over hold_shape
  let best: DefensiveIntent = 'track_mark';
  let bestScore = -Infinity;
  const order: DefensiveIntent[] = [
    'hold_shape',
    'track_mark',
    'press_holder',
    'cover_pass_lane',
    'step_into_carry_lane',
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
// computeDefensivePosition to read), and returns the matching PlayerDecision
// as a first-class type — same as off-ball returns support_run / create_space.

export function evaluateDefensiveDecision(
  player: GamePlayer,
  ballHolder: GamePlayer,
  allPlayers: GamePlayer[],
): import('@/GameEngine/Domain/DecisionTree').PlayerDecision {
  const cfg      = getDefenseConfig(player.team);
  const ownGoalX = player.attackDir === 1 ? 0 : PITCH_LENGTH;

  const markAssignments = assignMarkTargets(allPlayers, player.team);
  const markTargetId    = markAssignments.get(player.id);
  const markTarget      = markTargetId !== undefined
    ? allPlayers.find(p => p.id === markTargetId) ?? null
    : null;

  const distToHolder = Math.hypot(ballHolder.x - player.x, ballHolder.y - player.y);
  const distToMark   = markTarget
    ? Math.hypot(markTarget.x - player.x, markTarget.y - player.y)
    : Infinity;

  const holderThreat = Math.max(0, 1 - Math.abs(ballHolder.x - ownGoalX) / cfg.THREAT_HORIZON);
  const markThreat   = markTarget
    ? Math.max(0, 1 - Math.abs(markTarget.x - ownGoalX) / cfg.THREAT_HORIZON)
    : 0;

  const holderInMyCorridor = Math.abs(ballHolder.y - player.y)
    < DEFENSIVE_INTENT_CONFIG.CORRIDOR_HALF_WIDTH;

  const canGetGoalSideOfHolder = player.attackDir === 1
    ? player.x <= ballHolder.x
    : player.x >= ballHolder.x;

  const frontDefenderExists = allPlayers.some(p => {
    if (p.team !== player.team || p.role === 'GK' || p.id === player.id) return false;
    if (p.ballSupportScale >= 0.25) return false;
    return player.attackDir === 1 ? p.x < ballHolder.x : p.x > ballHolder.x;
  });

  const roleWeights = roleEngine(player.role).defensiveIntentWeights;

  // shapeAnchor/formation/ballPos are in DefensiveIntentContext but are only
  // used by the positioning branch (computeDefensivePosition). selectDefensiveIntent
  // never reads them, so we pass safe placeholders here.
  const ctx: DefensiveIntentContext = {
    player,
    ballHolder,
    markTarget,
    shapeAnchor: { x: player.x, y: player.y },
    cfg,
    allPlayers,
    formation: {} as Formation,
    ballPos:   { x: ballHolder.x, y: ballHolder.y },
    ownGoalX,
    distToHolder,
    distToMark,
    holderThreat,
    markThreat,
    holderInMyCorridor,
    canGetGoalSideOfHolder,
    holderHasBeatenFrontDefender: !frontDefenderExists,
    rolePressBias:     roleWeights.press_holder,
    roleCarryLaneBias: roleWeights.step_into_carry_lane,
    roleMarkBias:      roleWeights.track_mark,
  };

  const { intent, scores, carryLaneBonus } = selectDefensiveIntent(ctx);

  // Store in cache: computeDefensivePosition reads this to position the player.
  _intentCache[player.id] = intent;

  if (isDebugEnabled()) {
    gameBus.emit('defensiveScores', {
      playerId:     player.id,
      playerName:   player.name,
      chosenIntent: intent,
      scores,
      holderThreat,
      markThreat,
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
  const intent     = _intentCache[player.id] ?? 'hold_shape';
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
    const result = computePassLaneCoverTarget(shapeAnchor, player, ballHolder, markTarget, cfg);
    rawX = result.x;
    rawY = result.y;
  }

  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, rawX)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, rawY)),
  };
}
