import type { RosterPlayer } from "@/types/playerTypes";
import type { FormationSlot } from "@/types/formationSlots";
import { computeWeightedScore } from "@/GameInterface/playerHelpers";

/**
 * Auto-fills a lineup from available players for a given set of formation slots.
 *
 * Priority per slot:
 *  1. Players whose `positions` list includes the exact slot role (best score first).
 *  2. Any remaining unassigned player, scored by the slot's weighted score.
 *
 * Exported separately so non-player teams (AI squads) can reuse the same logic.
 */
export function autoFillLineup(slots: FormationSlot[], players: RosterPlayer[]): string[] {
  const used = new Set<string>();
  const result: string[] = new Array(slots.length).fill("");

  // First pass: assign the best role-matched player to each slot.
  for (let i = 0; i < slots.length; i++) {
    const role = slots[i]!.role;
    const candidates = players
      .filter(p => !used.has(p.id) && p.positions.includes(role))
      .sort((a, b) => computeWeightedScore(b.stats, role) - computeWeightedScore(a.stats, role));

    if (candidates[0]) {
      result[i] = candidates[0].id;
      used.add(candidates[0].id);
    }
  }

  // Second pass: fill any remaining slots with the best available player by slot score.
  for (let i = 0; i < slots.length; i++) {
    if (result[i]) continue;
    const role = slots[i]!.role;
    const remaining = players
      .filter(p => !used.has(p.id))
      .sort((a, b) => computeWeightedScore(b.stats, role) - computeWeightedScore(a.stats, role));

    if (remaining[0]) {
      result[i] = remaining[0].id;
      used.add(remaining[0].id);
    }
  }

  return result;
}

/** Returns true when a player is playing outside their listed positions. */
export function isOutOfPosition(player: RosterPlayer, slotRole: string): boolean {
  return !player.positions.includes(slotRole);
}
