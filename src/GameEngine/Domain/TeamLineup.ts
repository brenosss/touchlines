/**
 * TeamLineup — takes a player's base roster attributes and resolves them
 * into engine-ready `PlayerStats` in the context of their assigned role.
 *
 * The same player playing ST vs CB will get different game stats because
 * the role shapes how their attributes translate into engine behaviour.
 *
 * All output values are in engine units (yards, yards/second, 0..1 probabilities).
 */

import type { PlayerRole, PlayerStats } from '@/GameEngine/types';

/** Mirrors `Data/playerTypes.PlayerStatsRecord` — raw attributes on a 1–10 scale. */
interface RawAttrs {
  passing: number; vision: number; finishing: number; shotPower: number;
  pressing: number; tackling: number; speed: number; acceleration: number;
  firstTouch: number; dribbling: number;
}

/** Shoot range (yards from opponent goal) scaled by role and finishing. */
function shootRangeFor(role: PlayerRole, finishing: number): number {
  switch (role) {
    case 'CB':
    case 'CDM': return  8 + finishing * 0.8;   // ~9–16 yds
    case 'CM':
    case 'CAM': return 12 + finishing * 1.0;   // ~13–22 yds
    case 'LM':
    case 'RM':
    case 'LWB':
    case 'RWB':
    case 'LW':
    case 'RW':  return 15 + finishing * 1.2;   // ~16–27 yds
    case 'ST':  return 25 + finishing * 1.5;   // ~26–40 yds
    default:    return 0;                       // GK, LB, RB — no shooting
  }
}

/**
 * Resolve a player's raw attributes into game stats for their assigned role.
 *
 * This is the lineup contract: the same player could be fielded in different
 * roles with different effective stats each time.
 */
export function teamLineup(raw: RawAttrs, role: PlayerRole): PlayerStats {
  const avgSpeed = (raw.speed + raw.acceleration) / 2;

  return {
    withBall: {
      // ── Shooting ─────────────────────────────────────────────────────
      shootRange:    role === 'GK' ? 0 : shootRangeFor(role, raw.finishing),
      shootAccuracy: role === 'GK' ? 0 : Math.min(0.95, (raw.finishing + raw.shotPower) / 20),

      // ── Carrying ─────────────────────────────────────────────────────
      // GK: carryVision/Chance = 0 → bestCarryLane always returns null → always passes
      carrySpeed:   2   + avgSpeed        * 0.70,  // ~3–9 yds/s
      carryVision:  role === 'GK' ? 0 : 6 + raw.dribbling * 1.2,    // ~7–18 yds
      carryChance:  role === 'GK' ? 0 : 0.1 + raw.dribbling * 0.07, // ~0.17–0.80
      speed:        raw.speed        / 10,  // 0..1 normalised
      acceleration: raw.acceleration / 10,  // 0..1 normalised

      // ── Passing ──────────────────────────────────────────────────────
      passingSkill: raw.passing   / 10,  // 0..1 — execution quality
      vision:       raw.vision    / 10,  // 0..1 — spot best options
      firstTouch:   raw.firstTouch / 10, // 0..1 — receiver ball control
    },
    withoutBall: {
      // ── Pressing ────────────────────────────────────────────────────
      pressSpeed:   2 + avgSpeed * 0.70,      // ~3–9 yds/s (aligned with carrySpeed)
      pressRange:   8 + raw.pressing * 3,     // ~11–35 yds
      speed:        raw.speed        / 10,    // 0..1 normalised
      acceleration: raw.acceleration / 10,    // 0..1 normalised

      // ── Tackling ────────────────────────────────────────────────────
      tackleChance: 0.1 + raw.tackling * 0.07, // ~0.17–0.80

      // ── Interception (pressing awareness + vision) ──────────────────
      interceptionChance: 0.05 + raw.pressing * 0.05 + raw.vision * 0.02, // ~0.17–0.75
    },
  };
}
