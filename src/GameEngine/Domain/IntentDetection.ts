/**
 * IntentDetection — pure functions that decide a team's transient intent.
 *
 * Called by `reevaluateTeamIntents` in gameState.ts on TWO triggers:
 *   1. Possession transfer (team change) — recompute for both teams
 *   2. Periodic tick (every INTENT_REEVAL_INTERVAL game-seconds) — recompute
 *      for both teams while possession persists, catching mid-possession
 *      situational shifts (opponent advances, our numerical advantage flips)
 *
 * Each tactic gates its own intent — counter_attack tactic enables
 * counter_attack intent, etc. The same intent value may serve multiple
 * situations (offensive bias when in possession, defensive press boost when
 * defending — see counter_attack in IntentConfig). Future intents add a new
 * branch to detectTeamIntent and a new pure detector function.
 */

import type { GamePlayer, GameState, TeamId, TeamIntent } from '@/GameEngine/types';
import { getTeamTacticalStyle } from '@/GameEngine/Configs/AttackConfig';
import { PITCH_LENGTH, isInGoalScoreArea } from '@/GameEngine/Domain/pitch';

// ── Tunables ─────────────────────────────────────────────────────────────────

/**
 * Maximum number of opposing players allowed in the attacking 40 yards (their
 * attacking third) to trigger counter-attack. If more than this many are
 * committed forward, their defense is weak and we have space to exploit.
 */
const COUNTER_ATTACK_MAX_OPPONENTS_IN_ATTACKING_40 = 5;

// ── Public entry point ───────────────────────────────────────────────────────

/**
 * Decide the team's intent given the current state. Called for BOTH teams on
 * possession transfer and on the periodic re-evaluation tick — neither side is
 * forced to 'balanced' by the caller anymore.
 *
 * Each team holds exactly ONE intent at a time. Offensive intents fire when
 * the team has the ball; defensive intents fire when it doesn't.
 *
 * Tactic gating is intentionally narrow today: only counter_attack tactic
 * uses the dynamic intent system. Other tactics will gain access incrementally
 * as we balance them — see .claude/rules/game-engine/tactics-as-intents.md.
 */
export function detectTeamIntent(state: GameState, team: TeamId): TeamIntent {
  const style = getTeamTacticalStyle(team);

  if (style === 'counter_attack') {
    return detectCounterAttackTacticIntent(state, team);
  }

  // Future: other tactic gates here. Today, every other tactic stays balanced
  // — they'll opt into specific intents one at a time as we balance them.
  return 'balanced';
}

/**
 * Intent selector for the counter_attack tactic.
 *
 * • Has the ball + opponent committed forward → counter_attack (offensive bias)
 * • Defending + attackers progressed into our half + we have numerical
 *   advantage there → press_now (commit pressers, hunt the ball)
 * • Defending otherwise → hold_shape (deliberate low-line passive default)
 * • Has the ball but no counter opportunity → balanced (default attack)
 */
function detectCounterAttackTacticIntent(state: GameState, team: TeamId): TeamIntent {
  const holder = state.players.find(p => p.id === state.ballHolderId);
  const hasBall = holder?.team === team;

  if (hasBall) {
    if (isCounterAttackOpportunity(state, team)) return 'counter_attack';
    return 'balanced';
  }

  if (isPressNowOpportunity(state, team)) return 'press_now';
  return 'hold_shape';
}

// ── Counter-attack detector (offensive) ──────────────────────────────────────

/**
 * True when the opposing team has more than 5 players in the attacking 40 yards
 * (their attacking third). This means their defense is spread thin and we have
 * space to exploit on the counter-attack.
 */
function isCounterAttackOpportunity(state: GameState, team: TeamId): boolean {
  const holder = state.players.find(p => p.id === state.ballHolderId);
  if (!holder || holder.team !== team) return false;

  const opponentTeam = team === 'A' ? 'B' : 'A';
  let playersInAttacking40 = 0;

  for (const p of state.players) {
    if (p.team !== opponentTeam) continue;
    // Attacking 40 yards = last 40 yards in attacking direction
    // If attacking toward x=115: x > 75 (i.e., x - 75 > 0)
    // If attacking toward x=0: x < 40 (i.e., x - 75 < 0, but with their attackDir=-1)
    // General formula: (x - 75) * attackDir > 0
    if ((p.x - 75) * p.attackDir > 0) {
      playersInAttacking40++;
    }
  }

  return playersInAttacking40 > COUNTER_ATTACK_MAX_OPPONENTS_IN_ATTACKING_40;
}

// ── Press-now detector (defensive) ───────────────────────────────────────────

/**
 * True when the defending team should commit to pressing instead of holding
 * shape. Today the single trigger is: the ball holder has entered our
 * goal-score area (penalty box). At that moment the structured defense is
 * already collapsed around the box, so committing to high press is the right
 * answer — sitting in low block when the carrier is already in our box does
 * nothing.
 *
 * Future iterations may add escalation gates (numerical advantage, ball-side
 * support, etc.) but per current design the box entry alone is sufficient.
 *
 * Caller must already have established the team is defending; this only checks
 * the situational escalation gate.
 */
function isPressNowOpportunity(state: GameState, team: TeamId): boolean {
  const holder = state.players.find(p => p.id === state.ballHolderId);
  if (!holder || holder.team === team) return false;

  // Find this team's attack direction from any of its outfielders
  const sample = state.players.find(p => p.team === team && p.role !== 'GK');
  if (!sample) return false;
  const ownGoalX = sample.attackDir === 1 ? 0 : PITCH_LENGTH;

  return isInGoalScoreArea(holder.x, holder.y, ownGoalX);
}
