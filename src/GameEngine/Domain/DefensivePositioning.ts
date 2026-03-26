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
 *   6. Threat-based marking — unified mark + lane system that positions defenders
 *      on the ball→mark passing lane, with pull strength scaled by how close
 *      the marked opponent is to the defender's own goal (threat).
 *
 * No side effects. No gameState imports (avoids circular deps).
 */

import type { GamePlayer, Formation, TeamId } from '@/GameEngine/types';
import { resolveBasePosition } from '@/GameEngine/FormationSlots';
import { getDefenseConfig } from '@/GameEngine/Configs/DefenseConfig';

const PITCH_LENGTH   = 115;
const PITCH_CENTER_Y = 37;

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

export function computeDefensivePosition(
  player: GamePlayer,
  ballPos: { x: number; y: number },
  allPlayers: GamePlayer[],
  formation: Formation,
  ballHolderId: number,
  playerDecision: string | undefined,
  markTargetId: number | undefined,
): { x: number; y: number } {
  const { ballSupportScale, bounds } = player;
  const cfg = getDefenseConfig(player.team);

  const base = resolveBasePosition(player.slotIndex, player.attackDir, formation, 'defending');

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

  // ── Threat-based marking ────────────────────────────────────────────────
  // Unified system that blends two behaviours based on threat:
  //   Low threat  → weak pull toward the mark itself (keeps shape, stays aware)
  //   High threat → strong pull onto the ball→mark passing lane (cuts the lane)
  if (playerDecision !== 'press' && playerDecision !== 'tackle') {
    const markTarget = markTargetId !== undefined
      ? allPlayers.find(p => p.id === markTargetId) ?? null
      : null;
    const ballHolder = allPlayers.find(p => p.id === ballHolderId);

    if (markTarget && ballHolder) {
      const distFromOwnGoal = Math.abs(markTarget.x - ownGoalX);
      const threat = Math.max(0, 1 - distFromOwnGoal / cfg.THREAT_HORIZON);

      const laneT = cfg.MARK_LANE_T_FAR + (cfg.MARK_LANE_T_CLOSE - cfg.MARK_LANE_T_FAR) * threat;
      const laneX = ballHolder.x + (markTarget.x - ballHolder.x) * laneT;
      const laneY = ballHolder.y + (markTarget.y - ballHolder.y) * laneT;

      const targetX = markTarget.x + (laneX - markTarget.x) * threat;
      const targetY = markTarget.y + (laneY - markTarget.y) * threat;

      const pull = cfg.MARK_PULL_MIN + (cfg.MARK_PULL_MAX - cfg.MARK_PULL_MIN) * threat;
      rawX += (targetX - rawX) * pull;
      rawY += (targetY - rawY) * pull;
    }
  }

  return {
    x: Math.max(bounds.minX, Math.min(bounds.maxX, rawX)),
    y: Math.max(bounds.minY, Math.min(bounds.maxY, rawY)),
  };
}
