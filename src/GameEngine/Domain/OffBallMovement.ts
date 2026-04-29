import type { GamePlayer, PlayerRole, TeamIntent } from '@/GameEngine/types';
import { evaluateCarryLane, rot } from '@/GameEngine/Domain/CarryLaneEval';
import type { PlayerDecision } from '@/GameEngine/Domain/DecisionTree';
import { scorePassToReceiver } from '@/GameEngine/Domain/PassLanes';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';
import { applyOffBallIntent } from '@/GameEngine/Configs/IntentConfig';
import {
  OFF_BALL_CONFIG,
  INTENT_BUILD_UP,
  INTENT_WIDTH,
  getOffBallCarryConfig,
} from '@/GameEngine/Configs/OffBallConfig';
import {
  getTeamCarryConfig,
  getTeamAttackWidth,
  getTeamBuildUp,
  getTeamWidth,
  ATTACK_CONFIG,
} from '@/GameEngine/Configs/AttackConfig';
import { isDebugEnabled } from '@/GameEngine/Suport/DebugLog';
import { gameBus } from '@/GameEngine/Infrastructure/EventBus';
import { PITCH_LENGTH, PITCH_WIDTH, GOAL_Y_MIN, GOAL_Y_MAX } from '@/GameEngine/Domain/pitch';

// ── Constants ─────────────────────────────────────────────────────────────────

const PITCH_CENTER_Y = 37;
const CREATE_SPACE_MIN_BIAS = 0.5;

// ── Types ─────────────────────────────────────────────────────────────────────

type OffBallIntent =
  | 'support_behind_ball'
  | 'lateral_unmark'
  | 'forward_penetration'
  | 'width_gain';

const ALL_INTENTS: OffBallIntent[] = [
  'support_behind_ball',
  'lateral_unmark',
  'forward_penetration',
  'width_gain',
];

interface OffBallContext {
  player:           GamePlayer;
  ballHolder:       GamePlayer;
  opponents:        GamePlayer[];
  allPlayers:       GamePlayer[];
  offsideLine:      number | null;
  intent:           TeamIntent;
  // Derived signals
  currentPassScore: number;
  isAheadOfBall:    boolean;
  relativeAdvance:  number;
  localPressure:    number;
  localCrowding:    number;
  visionNorm:       number;
  roleBias:         number;
  buildUpTactic:    'possession' | 'balanced' | 'direct';
  widthTactic:      'narrow' | 'normal' | 'wide';
  touchlineDir:     number;
  goalX:            number;
  goalTargetY:      number;
  carryConfig:      ReturnType<typeof getOffBallCarryConfig>;
}

// ── Public role helpers ───────────────────────────────────────────────────────

export function getOffBallBias(role: PlayerRole): number {
  return roleEngine(role).offBallBias;
}

// ── Shared helpers ────────────────────────────────────────────────────────────

/**
 * Anti-clustering penalty evaluated at the projected target position.
 * All nearby teammates contribute so a cluster of three is penalised more than two.
 */
function getSeparationScore(
  targetX: number, targetY: number,
  player: GamePlayer, allPlayers: GamePlayer[],
): number {
  let score = 1.0;
  for (const p of allPlayers) {
    if (p.id === player.id || p.team !== player.team) continue;
    const d = Math.sqrt((p.x - targetX) ** 2 + (p.y - targetY) ** 2);
    if (d < OFF_BALL_CONFIG.IDEAL_SPACING) {
      score -= (1 - d / OFF_BALL_CONFIG.IDEAL_SPACING) * OFF_BALL_CONFIG.CLUSTER_PENALTY_PER_PLAYER;
    }
  }
  return Math.max(0, score);
}

function createSpaceDirection(
  player: GamePlayer, allPlayers: GamePlayer[],
): { dx: number; dy: number } {
  let nearestOpp: GamePlayer | null = null;
  let nearestDist = Infinity;
  for (const p of allPlayers) {
    if (p.team === player.team) continue;
    const d = Math.sqrt((p.x - player.x) ** 2 + (p.y - player.y) ** 2);
    if (d < nearestDist) { nearestDist = d; nearestOpp = p; }
  }
  if (!nearestOpp || nearestDist < 0.1) return { dx: player.attackDir, dy: 0 };
  let awayDx = player.x - nearestOpp.x;
  let awayDy = player.y - nearestOpp.y;
  const len  = Math.sqrt(awayDx * awayDx + awayDy * awayDy);
  awayDx /= len;
  awayDy /= len;
  return { dx: awayDx, dy: awayDy };
}

/** Candidate lane directions toward goal — used by forward_penetration. */
function buildCandidateLanes(
  baseDx: number, baseDy: number, visionNorm: number,
): { dx: number; dy: number }[] {
  const lanes: { dx: number; dy: number }[] = [
    { dx: baseDx, dy: baseDy },
    rot(baseDx, baseDy, -Math.PI / 6),
    rot(baseDx, baseDy, +Math.PI / 6),
  ];
  if (visionNorm > 0.4) {
    lanes.push(rot(baseDx, baseDy, -Math.PI / 12));
    lanes.push(rot(baseDx, baseDy, +Math.PI / 12));
  }
  if (visionNorm > 0.6) {
    lanes.push(rot(baseDx, baseDy, -Math.PI / 4));
    lanes.push(rot(baseDx, baseDy, +Math.PI / 4));
  }
  if (visionNorm > 0.8) {
    lanes.push(rot(baseDx, baseDy, -Math.PI / 3));
    lanes.push(rot(baseDx, baseDy, +Math.PI / 3));
    lanes.push(rot(baseDx, baseDy, -Math.PI / 2));
  }
  return lanes;
}

// ── Context builder ───────────────────────────────────────────────────────────

function buildContext(
  player:      GamePlayer,
  ballHolder:  GamePlayer,
  allPlayers:  GamePlayer[],
  opponents:   GamePlayer[],
  offsideLine: number | null,
  intent:      TeamIntent,
): OffBallContext {
  const visionNorm      = Math.min(1, player.runtimeStats.withBall.carryVision / 18);
  const relativeAdvance = (player.x - ballHolder.x) * player.attackDir;
  const isAheadOfBall   = relativeAdvance > 0;

  // Local pressure: opponent density near player (0..1)
  let pressureCount = 0;
  for (const opp of opponents) {
    const d = Math.sqrt((opp.x - player.x) ** 2 + (opp.y - player.y) ** 2);
    if (d < OFF_BALL_CONFIG.LOCAL_PRESSURE_RADIUS) pressureCount++;
  }
  const localPressure = Math.min(1, pressureCount / 2);

  // Local crowding: teammate density near player (0..1)
  let crowdCount = 0;
  for (const p of allPlayers) {
    if (p.id === player.id || p.team !== player.team) continue;
    const d = Math.sqrt((p.x - player.x) ** 2 + (p.y - player.y) ** 2);
    if (d < OFF_BALL_CONFIG.LOCAL_CROWDING_RADIUS) crowdCount++;
  }
  const localCrowding = Math.min(1, crowdCount / 2);

  const goalX       = player.attackDir === 1 ? PITCH_LENGTH : 0;
  const goalTargetY = Math.max(GOAL_Y_MIN, Math.min(GOAL_Y_MAX, player.y));
  const touchlineDir: number = player.y < PITCH_CENTER_Y ? -1 : 1;

  return {
    player, ballHolder, opponents, allPlayers, offsideLine,
    intent,
    currentPassScore: scorePassToReceiver(ballHolder, player, opponents, intent),
    isAheadOfBall,
    relativeAdvance,
    localPressure,
    localCrowding,
    visionNorm,
    roleBias:     roleEngine(player.role).offBallBias,
    buildUpTactic: getTeamBuildUp(player.team),
    widthTactic:   getTeamWidth(player.team),
    touchlineDir,
    goalX,
    goalTargetY,
    carryConfig: getOffBallCarryConfig(player.role, getTeamCarryConfig(player.team)),
  };
}

// ── Stage 1: Intent selection ─────────────────────────────────────────────────

/**
 * Scores each off-ball intent family and returns the highest-scoring one
 * alongside all raw scores (for debug).
 *
 * Formula per intent:
 *   baseScore = roleWeight × buildUpMultiplier × widthMultiplier
 *   then shaped by context (pass score, advance, pressure, crowding, position)
 */
function selectOffBallIntent(ctx: OffBallContext): {
  intent: OffBallIntent;
  scores: Record<OffBallIntent, number>;
} {
  const roleWeights  = roleEngine(ctx.player.role).offBallIntentWeights;
  const buildUpMult  = INTENT_BUILD_UP[ctx.buildUpTactic];
  const widthMult    = INTENT_WIDTH[ctx.widthTactic];
  const movementUrgency = Math.max(0, 1 - ctx.currentPassScore); // high when player is a bad option

  const scores: Record<OffBallIntent, number> = {
    support_behind_ball: 0,
    lateral_unmark:      0,
    forward_penetration: 0,
    width_gain:          0,
  };

  // Base from role weights × tactic multipliers
  for (const intent of ALL_INTENTS) {
    scores[intent] = roleWeights[intent] * buildUpMult[intent] * widthMult[intent];
  }

  // support_behind_ball — less useful when already in front, more urgent when bad option
  if (ctx.isAheadOfBall) scores.support_behind_ball *= 0.5;
  scores.support_behind_ball *= (0.5 + movementUrgency * 0.5);

  // lateral_unmark — primary answer to "I am a bad passing option"
  if (ctx.currentPassScore < OFF_BALL_CONFIG.LOW_PASS_SCORE) {
    scores.lateral_unmark *= 1 + (1 - ctx.currentPassScore) * 2.0;
  }
  scores.lateral_unmark *= (0.3 + ctx.localPressure * 0.7);
  scores.lateral_unmark *= (0.3 + ctx.localCrowding * 0.7);

  // forward_penetration — boost when holder just received (give-and-go / burst-run pattern)
  // Players within 15 yards make sharp forward runs when a teammate receives centrally.
  if (ctx.ballHolder.justReceivedTicks > 0) {
    const distToHolder = Math.sqrt(
      (ctx.player.x - ctx.ballHolder.x) ** 2 + (ctx.player.y - ctx.ballHolder.y) ** 2,
    );
    if (distToHolder < 15) {
      scores.forward_penetration += 0.35;
    }
  }

  // forward_penetration — reduce if already very far ahead or very far behind
  if (ctx.relativeAdvance > OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD) {
    const excess  = ctx.relativeAdvance - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
    const range   = OFF_BALL_CONFIG.MAX_ADVANCE_AHEAD - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
    const t       = Math.min(1, excess / range);
    scores.forward_penetration *= (1 - t * 0.9);
  }
  if (ctx.relativeAdvance < -20) {
    scores.forward_penetration *= 0.5; // too far behind to make a useful run
  }

  // width_gain — reduce if already near the touchline.
  // Steeper than a single threshold: a winger pinned at <3 yds has no useful
  // width gain available, so the intent must lose to lateral_unmark / forward
  // penetration / support_behind_ball even when those are themselves penalised.
  const touchlineY   = ctx.touchlineDir < 0 ? 0 : PITCH_WIDTH;
  const distToLine   = Math.abs(ctx.player.y - touchlineY);
  if      (distToLine < 3)  scores.width_gain *= 0.05;
  else if (distToLine < 6)  scores.width_gain *= 0.20;
  else if (distToLine < 10) scores.width_gain *= 0.50;

  // ── Team intent multipliers (counter_attack, etc.) ──────────────────────
  // Layered AFTER all tactic/context shaping so it acts as the final bias.
  const finalScores = applyOffBallIntent(scores, ctx.intent);

  // Pick highest
  let best: OffBallIntent = 'forward_penetration';
  let bestScore = -Infinity;
  for (const intent of ALL_INTENTS) {
    if (finalScores[intent] > bestScore) {
      bestScore = finalScores[intent];
      best = intent;
    }
  }
  return { intent: best, scores: finalScores };
}

// ── Stage 2: Target generation ────────────────────────────────────────────────

function clampToPitch(x: number, y: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(PITCH_LENGTH, x)),
    y: Math.max(0, Math.min(PITCH_WIDTH,  y)),
  };
}

/**
 * Produces candidate target positions for the chosen intent.
 * All targets are clamped to pitch boundaries before being returned.
 */
function generateOffBallTargets(
  intent: OffBallIntent,
  ctx:    OffBallContext,
): { x: number; y: number }[] {
  const { player, ballHolder } = ctx;
  const attackDir = player.attackDir;

  switch (intent) {
    case 'support_behind_ball': {
      const back = OFF_BALL_CONFIG.SUPPORT_BEHIND_OFFSET;
      const bx   = ballHolder.x;
      const by   = ballHolder.y;
      return [
        clampToPitch(bx - attackDir * back,       by      ),
        clampToPitch(bx - attackDir * back,       by +  8 ),
        clampToPitch(bx - attackDir * back,       by -  8 ),
        clampToPitch(bx - attackDir * (back / 2), by +  5 ),
        clampToPitch(bx - attackDir * (back / 2), by -  5 ),
        clampToPitch(bx,                          by + 10 ),
        clampToPitch(bx,                          by - 10 ),
      ];
    }

    case 'lateral_unmark': {
      const ox = OFF_BALL_CONFIG.LATERAL_UNMARK_OFFSET;
      return [
        clampToPitch(player.x,                 player.y + ox),
        clampToPitch(player.x,                 player.y - ox),
        clampToPitch(player.x + attackDir * 4, player.y + ox),
        clampToPitch(player.x + attackDir * 4, player.y - ox),
        clampToPitch(player.x - attackDir * 4, player.y + ox),
        clampToPitch(player.x - attackDir * 4, player.y - ox),
      ];
    }

    case 'forward_penetration': {
      const lookahead = OFF_BALL_CONFIG.FORWARD_PENETRATION_LOOKAHEAD;
      const tgDx      = ctx.goalX - player.x;
      const tgDy      = ctx.goalTargetY - player.y;
      const tgDist    = Math.sqrt(tgDx * tgDx + tgDy * tgDy);
      if (tgDist < 0.01) return [clampToPitch(player.x + attackDir * lookahead, player.y)];
      const bDx   = tgDx / tgDist;
      const bDy   = tgDy / tgDist;
      const lanes = buildCandidateLanes(bDx, bDy, ctx.visionNorm);
      return lanes.map(l => clampToPitch(
        player.x + l.dx * lookahead,
        player.y + l.dy * lookahead,
      ));
    }

    case 'width_gain': {
      const tDir = ctx.touchlineDir;
      const wo   = OFF_BALL_CONFIG.WIDTH_GAIN_OFFSET;
      return [
        clampToPitch(player.x,                 player.y + tDir * wo         ),
        clampToPitch(player.x,                 player.y + tDir * (wo * 1.5) ),
        clampToPitch(player.x + attackDir * 5, player.y + tDir * wo         ),
        clampToPitch(player.x + attackDir * 5, player.y + tDir * (wo * 1.5) ),
        clampToPitch(player.x - attackDir * 4, player.y + tDir * wo         ),
      ];
    }
  }
}

// ── Stage 3: Target scoring ───────────────────────────────────────────────────

/**
 * Soft penalty for targets outside the player's movement bounds.
 * Proportional to how far outside — targets inside bounds have zero penalty.
 */
function getRoleFitPenalty(player: GamePlayer, target: { x: number; y: number }): number {
  const xOverrun = Math.max(0,
    target.x - player.bounds.maxX,
    player.bounds.minX - target.x,
  );
  const yOverrun = Math.max(0,
    target.y - player.bounds.maxY,
    player.bounds.minY - target.y,
  );
  return (xOverrun + yOverrun) * OFF_BALL_CONFIG.ROLE_FIT_PENALTY_SCALE;
}

/**
 * Score a single candidate target for the chosen intent.
 *
 * Formula:
 *   spaceScore × SPACE_WEIGHT
 *   + separationScore × SEPARATION_WEIGHT
 *   − roleFitPenalty × ROLE_FIT_WEIGHT
 *   − ballRelPenalty × BALL_REL_WEIGHT
 *   − offsidePenalty
 */
function scoreOffBallTarget(
  intent: OffBallIntent,
  target: { x: number; y: number },
  ctx:    OffBallContext,
): number {
  const { player, opponents, allPlayers, offsideLine } = ctx;

  // Space openness: evaluate carry lane pointing at target
  const dx   = target.x - player.x;
  const dy   = target.y - player.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  const dirX = dist > 0.1 ? dx / dist : player.attackDir;
  const dirY = dist > 0.1 ? dy / dist : 0;
  const spaceScore = Math.max(0, evaluateCarryLane(
    player, dirX, dirY, ctx.goalTargetY, opponents, ctx.carryConfig,
  ));

  // Separation at target (standard anti-clustering)
  let separationScore = getSeparationScore(target.x, target.y, player, allPlayers);

  // Same-role penalty (2× standard) — forces two STs / two CMs to split zones
  for (const p of allPlayers) {
    if (p.id === player.id || p.team !== player.team || p.role !== player.role) continue;
    const d = Math.sqrt((p.x - target.x) ** 2 + (p.y - target.y) ** 2);
    if (d < OFF_BALL_CONFIG.IDEAL_SPACING) {
      separationScore -= (1 - d / OFF_BALL_CONFIG.IDEAL_SPACING) * OFF_BALL_CONFIG.CLUSTER_PENALTY_PER_PLAYER * 2;
    }
  }
  separationScore = Math.max(0, separationScore);

  // Role-fit penalty
  const roleFitPenalty = getRoleFitPenalty(player, target);

  // Ball-relation penalty (intent-specific)
  let ballRelPenalty = 0;
  if (intent === 'forward_penetration' && ctx.relativeAdvance > OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD) {
    const excess = ctx.relativeAdvance - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
    const range  = OFF_BALL_CONFIG.MAX_ADVANCE_AHEAD - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
    ballRelPenalty = Math.min(1, excess / range) * 0.5;
  }

  // Offside penalty
  let offsidePenalty = 0;
  if (offsideLine !== null) {
    const fwd    = player.attackDir;
    const safeX  = offsideLine - fwd * ATTACK_CONFIG.OFFSIDE_MARGIN;
    const overrun = (target.x - safeX) * fwd;
    if (overrun > 0) offsidePenalty = overrun * ATTACK_CONFIG.OFFSIDE_AWARENESS * 0.15;
  }

  return spaceScore      * OFF_BALL_CONFIG.SPACE_WEIGHT
       + separationScore * OFF_BALL_CONFIG.SEPARATION_WEIGHT
       - roleFitPenalty  * OFF_BALL_CONFIG.ROLE_FIT_WEIGHT
       - ballRelPenalty  * OFF_BALL_CONFIG.BALL_REL_WEIGHT
       - offsidePenalty;
}

// ── Main evaluator ────────────────────────────────────────────────────────────

export function evaluateOffBall(
  player:      GamePlayer,
  ballHolder:  GamePlayer,
  allPlayers:  GamePlayer[],
  offsideLine: number | null,
  teamIntent:  TeamIntent = 'balanced',
): PlayerDecision {
  const opponents = allPlayers.filter(p => p.team !== player.team);

  // Build shared context (computes pass score, pressure, crowding, tactic lookups)
  const ctx = buildContext(player, ballHolder, allPlayers, opponents, offsideLine, teamIntent);

  // Stage 1: choose movement intent
  const { intent, scores: intentScores } = selectOffBallIntent(ctx);

  // Stage 2: generate candidate targets for that intent
  const targets = generateOffBallTargets(intent, ctx);

  // Stage 3: score each target and pick the best
  let bestScore  = -Infinity;
  let bestTarget = targets[0] ?? { x: player.x + player.attackDir, y: player.y };

  for (const target of targets) {
    const score = scoreOffBallTarget(intent, target, ctx);
    if (score > bestScore) {
      bestScore  = score;
      bestTarget = target;
    }
  }

  // Fallback when no target is good enough
  if (bestScore < OFF_BALL_CONFIG.MIN_SCORE_THRESHOLD) {
    const roleBias = getOffBallBias(player.role);
    if (roleBias >= CREATE_SPACE_MIN_BIAS) {
      const away = createSpaceDirection(player, allPlayers);
      if (isDebugEnabled()) {
        gameBus.emit('offBallScores', {
          playerId: player.id, playerName: player.name,
          bestScore, intent, intentScores, decision: 'create_space',
          currentPassScore: ctx.currentPassScore,
        });
      }
      return { type: 'create_space', dx: away.dx, dy: away.dy };
    }
    if (isDebugEnabled()) {
      gameBus.emit('offBallScores', {
        playerId: player.id, playerName: player.name,
        bestScore, intent, intentScores, decision: 'idle',
        currentPassScore: ctx.currentPassScore,
      });
    }
    return { type: 'idle' };
  }

  // Convert best target position to a direction vector
  const ddx  = bestTarget.x - player.x;
  const ddy  = bestTarget.y - player.y;
  const ddist = Math.sqrt(ddx * ddx + ddy * ddy);
  const dirX  = ddist > 0.1 ? ddx / ddist : player.attackDir;
  const dirY  = ddist > 0.1 ? ddy / ddist : 0;

  if (isDebugEnabled()) {
    gameBus.emit('offBallScores', {
      playerId: player.id, playerName: player.name,
      bestScore, intent, intentScores, decision: 'support_run',
      currentPassScore: ctx.currentPassScore,
    });
  }
  return { type: 'support_run', dx: dirX, dy: dirY };
}
