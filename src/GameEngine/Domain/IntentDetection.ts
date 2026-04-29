/**
 * IntentDetection — pure functions that decide a team's transient intent
 * the moment possession changes hands.
 *
 * Called once per possession transfer (team change) by gameState.ts. Returns
 * the new intent for the team that just gained the ball. The team that just
 * LOST possession is always reset to 'balanced' by the caller.
 *
 * Each tactic gates its own intent — counter_attack tactic enables
 * counter_attack intent, etc. Future intents add a new branch to
 * detectTeamIntent and a new pure detector function.
 */

import type { GamePlayer, GameState, TeamId, TeamIntent } from '@/GameEngine/types';
import { getTeamTacticalStyle } from '@/GameEngine/Configs/AttackConfig';

// ── Tunables ─────────────────────────────────────────────────────────────────

/**
 * Maximum number of opposing players allowed in the attacking 40 yards (their
 * attacking third) to trigger counter-attack. If more than this many are
 * committed forward, their defense is weak and we have space to exploit.
 */
const COUNTER_ATTACK_MAX_OPPONENTS_IN_ATTACKING_40 = 5;

// ── Public entry point ───────────────────────────────────────────────────────

/**
 * Decide the team's intent given the current state and which team just won
 * possession. The caller has already updated `state.ballHolderId` to the new
 * holder; we read it here.
 */
export function detectTeamIntent(state: GameState, team: TeamId): TeamIntent {
  const style = getTeamTacticalStyle(team);

  if (style === 'counter_attack' && isCounterAttackOpportunity(state, team)) {
    return 'counter_attack';
  }

  // Future: branches for other tactic→intent gates go here.
  return 'balanced';
}

// ── Counter-attack detector ──────────────────────────────────────────────────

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
