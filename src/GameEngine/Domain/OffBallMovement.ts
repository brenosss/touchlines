import type { GamePlayer, PlayerRole } from '@/GameEngine/types';
import { evaluateCarryLane, rot } from '@/GameEngine/Domain/CarryLaneEval';
import type { PlayerDecision } from '@/GameEngine/Domain/DecisionTree';
import { roleEngine } from '@/GameEngine/Domain/roleEngineData';
import { OFF_BALL_CONFIG, getOffBallCarryConfig } from '@/GameEngine/Configs/OffBallConfig';
import { getTeamCarryConfig, getTeamAttackWidth, ATTACK_CONFIG } from '@/GameEngine/Configs/AttackConfig';
import { isDebugEnabled } from '@/GameEngine/Suport/DebugLog';
import { gameBus } from '@/GameEngine/Infrastructure/EventBus';

const PITCH_LENGTH   = 115;
const PITCH_CENTER_Y = 37;
const GOAL_Y_MIN     = 33;
const GOAL_Y_MAX     = 41;

export function getOffBallBias(role: PlayerRole): number {
  return roleEngine(role).offBallBias;
}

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

function isPassLaneClear(
  from: GamePlayer, to: GamePlayer, opponents: GamePlayer[],
): boolean {
  const vx   = to.x - from.x;
  const vy   = to.y - from.y;
  const dist = Math.sqrt(vx * vx + vy * vy);
  if (dist < 1) return true;

  const ux = vx / dist;
  const uy = vy / dist;

  for (const opp of opponents) {
    const ox   = opp.x - from.x;
    const oy   = opp.y - from.y;
    const proj = ox * ux + oy * uy;
    if (proj < 0 || proj > dist) continue;
    const perpX = ox - proj * ux;
    const perpY = oy - proj * uy;
    if (Math.sqrt(perpX * perpX + perpY * perpY) < 2.5) return false;
  }
  return true;
}

function getPassAvailabilityScore(
  ballHolder: GamePlayer, player: GamePlayer, opponents: GamePlayer[],
): number {
  const clear = isPassLaneClear(ballHolder, player, opponents) ? 1 : 0;
  const dist  = Math.sqrt(
    (ballHolder.x - player.x) ** 2 + (ballHolder.y - player.y) ** 2,
  );
  const distScore = Math.min(1, 10 / Math.max(1, dist));
  return clear * OFF_BALL_CONFIG.PASS_LANE_WEIGHT
       + distScore * OFF_BALL_CONFIG.PASS_DISTANCE_WEIGHT;
}

/**
 * Separation score for a projected target position.
 *
 * Evaluated at the lane's target (not the player's current position) so that
 * lanes pointing into crowded areas are penalised before the player commits.
 * All nearby teammates contribute — not just the nearest — so a cluster of
 * three players running to the same zone is punished more than two.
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

const CREATE_SPACE_MIN_BIAS = 0.5;

export function evaluateOffBall(
  player: GamePlayer,
  ballHolder: GamePlayer,
  allPlayers: GamePlayer[],
  offsideLine: number | null,
): PlayerDecision {
  const roleBias  = getOffBallBias(player.role);
  const opponents = allPlayers.filter(p => p.team !== player.team);

  const goalX       = player.attackDir === 1 ? PITCH_LENGTH : 0;
  const goalTargetY = Math.max(GOAL_Y_MIN, Math.min(GOAL_Y_MAX, player.y));
  const tgDx        = goalX - player.x;
  const tgDy        = goalTargetY - player.y;
  const tgDist      = Math.sqrt(tgDx * tgDx + tgDy * tgDy);

  if (tgDist < 0.01) return { type: 'idle' };

  const baseDx = tgDx / tgDist;
  const baseDy = tgDy / tgDist;

  const visionNorm = Math.min(1, player.stats.withBall.carryVision / 18);
  const lookahead  = OFF_BALL_CONFIG.BASE_LOOKAHEAD
    + (OFF_BALL_CONFIG.MAX_LOOKAHEAD - OFF_BALL_CONFIG.BASE_LOOKAHEAD) * visionNorm;
  const lanes      = buildCandidateLanes(baseDx, baseDy, visionNorm);
  const cfg        = getOffBallCarryConfig(player.role, getTeamCarryConfig(player.team));

  // How far this player is ahead of the ball holder in the attack direction.
  // Positive = player is already in front of the ball.
  const relativeAdvance = (player.x - ballHolder.x) * player.attackDir;

  // When the player is ahead of the ball, add a drop lane pointing back toward
  // the ball holder so the scorer can choose "drop short to receive" over a
  // forward run that's penalised by the advance factor.
  let dropLaneIndex = -1;
  if (relativeAdvance > 0) {
    const dx = ballHolder.x - player.x;
    const dy = ballHolder.y - player.y;
    const d  = Math.sqrt(dx * dx + dy * dy);
    if (d > 0.1) {
      dropLaneIndex = lanes.length;
      lanes.push({ dx: dx / d, dy: dy / d });
    }
  }

  const roleDeltas   = roleEngine(player.role).offBallCarryDeltas;
  const dropLaneBias = roleDeltas.dropLaneBias;
  // Scale role width preference by the team's tactical width setting:
  // narrow (0.3) suppresses width runs, wide (0.9) amplifies them.
  const widthBias    = roleDeltas.widthBias * getTeamAttackWidth(player.team);
  // Direction toward the player's touchline: negative dy = toward y=0 (left),
  // positive dy = toward y=74 (right). Derived from position so left/right
  // roles automatically favour the correct side.
  const touchlineDir = player.y < PITCH_CENTER_Y ? -1 : 1;

  let bestScore        = -Infinity;
  let bestDx           = baseDx;
  let bestDy           = baseDy;
  let bestCarryLike    = 0;
  let bestPassScore    = 0;
  let bestSeparation   = 0;

  for (let i = 0; i < lanes.length; i++) {
    const lane = lanes[i]!;
    const projX = player.x + lane.dx * lookahead;
    const projY = player.y + lane.dy * lookahead;

    const carryLikeScore  = evaluateCarryLane(
      player, lane.dx, lane.dy, goalTargetY, opponents, cfg,
    );
    const passScore       = getPassAvailabilityScore(ballHolder, player, opponents);
    const separationScore = getSeparationScore(projX, projY, player, allPlayers);
    const visionBonus     = visionNorm * OFF_BALL_CONFIG.VISION_WEIGHT;

    let score =
      carryLikeScore  * OFF_BALL_CONFIG.BASE_WEIGHT +
      passScore       * OFF_BALL_CONFIG.PASS_WEIGHT +
      separationScore * OFF_BALL_CONFIG.SEPARATION_WEIGHT +
      visionBonus;

    // Penalise forward-going lanes when the player is already far ahead of the ball.
    // Lateral/backward lanes are unaffected so the player can still drop to receive.
    const isForwardLane = lane.dx * player.attackDir > 0.3;
    if (isForwardLane && relativeAdvance > OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD) {
      const excess = relativeAdvance - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
      const range  = OFF_BALL_CONFIG.MAX_ADVANCE_AHEAD - OFF_BALL_CONFIG.MAX_ADVANCE_THRESHOLD;
      const t      = Math.min(1, excess / range);
      const factor = 1 - t * (1 - OFF_BALL_CONFIG.MAX_ADVANCE_FLOOR);
      score *= factor;
    }

    // Bonus for the drop lane, scaled by role preference for supporting the ball carrier.
    if (i === dropLaneIndex) score += dropLaneBias;

    // Width bonus: reward lanes that move the player toward their touchline.
    // lane.dy * touchlineDir > 0 means the lane goes wider; clamp to [0,1].
    if (widthBias > 0) {
      const widthMovement = Math.max(0, lane.dy * touchlineDir);
      score += widthBias * widthMovement;
    }

    // Penalise lanes that project into offside territory
    if (offsideLine !== null) {
      const fwd        = player.attackDir;
      const projectedX = player.x + lane.dx * lookahead;
      const safeX      = offsideLine - fwd * ATTACK_CONFIG.OFFSIDE_MARGIN;
      const overrun    = (projectedX - safeX) * fwd;
      if (overrun > 0) {
        score -= overrun * ATTACK_CONFIG.OFFSIDE_AWARENESS * 0.15;
      }
    }

    if (score > bestScore) {
      bestScore      = score;
      bestDx         = lane.dx;
      bestDy         = lane.dy;
      bestCarryLike  = carryLikeScore;
      bestPassScore  = passScore;
      bestSeparation = separationScore;
    }
  }

  if (bestScore < OFF_BALL_CONFIG.MIN_SCORE_THRESHOLD) {
    if (roleBias >= CREATE_SPACE_MIN_BIAS) {
      const away = createSpaceDirection(player, allPlayers);
      if (isDebugEnabled()) {
        gameBus.emit('offBallScores', {
          playerId: player.id, playerName: player.name,
          bestScore, carryLikeScore: bestCarryLike, passScore: bestPassScore,
          separationScore: bestSeparation, decision: 'create_space',
        });
      }
      return { type: 'create_space', dx: away.dx, dy: away.dy };
    }
    if (isDebugEnabled()) {
      gameBus.emit('offBallScores', {
        playerId: player.id, playerName: player.name,
        bestScore, carryLikeScore: bestCarryLike, passScore: bestPassScore,
        separationScore: bestSeparation, decision: 'idle',
      });
    }
    return { type: 'idle' };
  }

  if (isDebugEnabled()) {
    gameBus.emit('offBallScores', {
      playerId: player.id, playerName: player.name,
      bestScore, carryLikeScore: bestCarryLike, passScore: bestPassScore,
      separationScore: bestSeparation, decision: 'support_run',
    });
  }
  return { type: 'support_run', dx: bestDx, dy: bestDy };
}
