/**
 * FinancialService — central ledger for all in-game money operations.
 *
 * Money sources of truth:
 *   Player's club  → SaveMeta.clubMoney  (overall balance)
 *                    squad.finances.transferBudget  (allocation for transfers)
 *   AI clubs       → squad.finances.transferBudget  (their available funds)
 *
 * All monetary mutations go through this module. Never write clubMoney or
 * transferBudget directly from route handlers or domain functions.
 */

import { saveService } from "@/backend/SaveService";
import type { SaveMeta } from "@/backend/SaveService";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import { Player } from "@/Domain/Player";

// ── Constants ─────────────────────────────────────────────────────────────────

export const TICKET_PRICE = 25;
export const HOME_FILL_RATE = 0.65;

// ── Internal helpers ──────────────────────────────────────────────────────────

function estimateWeeklyWage(p: RosterPlayer): number {
  const rating = Player.weightedScore(p.stats, p.positions[0] ?? "CM");
  return Math.round(Math.pow(rating, 2.2) * 50);
}

// ── Balance getters ───────────────────────────────────────────────────────────

/** Player club overall balance from SaveMeta. */
export function getPlayerClubBalance(meta: SaveMeta): number {
  return meta.clubMoney ?? 0;
}

/**
 * AI club available funds, tracked in squad.finances.transferBudget.
 * AI clubs have no SaveMeta equivalent, so this is their source of truth.
 */
export function getAITransferBudget(squad: Squad): number {
  return squad.finances?.transferBudget ?? 0;
}

// ── Pure financial calculations (no side effects) ─────────────────────────────

/**
 * Net weekly P/L for a squad:
 *   commercial_income / 52  −  total_weekly_salaries  −  operational (10% of salaries)
 */
export function calcWeeklyDelta(squad: Squad): number {
  const weeklyCommercial = Math.round((squad.finances?.commercial ?? 0) / 52);
  const weeklyPlayerSalary = squad.players.reduce((sum, p) => sum + estimateWeeklyWage(p), 0);
  const weeklyOperational = Math.round(weeklyPlayerSalary * 0.1);
  return weeklyCommercial - weeklyPlayerSalary - weeklyOperational;
}

/** Home matchday ticket revenue based on stadium capacity. */
export function calcMatchdayRevenue(squad: Squad): number {
  const capacity = squad.venue?.capacity ?? 0;
  return capacity > 0 ? Math.round(capacity * HOME_FILL_RATE * TICKET_PRICE) : 0;
}

// ── Season start ──────────────────────────────────────────────────────────────

/**
 * Credit the full season broadcasting fee to the player's club balance.
 * Called once when a new save is created.
 */
export async function applyBroadcasting(
  saveId: string,
  meta: SaveMeta,
  leagueSlug: string,
  clubSlug: string,
): Promise<SaveMeta> {
  const squad = await saveService.getSquad(saveId, leagueSlug, clubSlug);
  const broadcasting = squad?.finances?.broadcasting ?? 0;
  if (broadcasting <= 0) return meta;
  return saveService.updateMeta(saveId, {
    clubMoney: (meta.clubMoney ?? 0) + broadcasting,
  });
}

// ── Transfer fee exchange ─────────────────────────────────────────────────────

type ClubRef = {
  squad: Squad;
  leagueSlug: string;
  clubSlug: string;
  isPlayerClub: boolean;
};

/**
 * Move a transfer fee from the buyer to the seller and persist all changes.
 *
 * For the player's club (either side):
 *   - SaveMeta.clubMoney is updated
 *   - squad.finances.transferBudget is reduced when buying
 *
 * For AI clubs:
 *   - squad.finances.transferBudget is adjusted directly
 *
 * Returns the updated SaveMeta.
 */
export async function executeTransferFee(
  saveId: string,
  meta: SaveMeta,
  buyer: ClubRef,
  seller: ClubRef,
  fee: number,
): Promise<SaveMeta> {
  let newClubMoney = meta.clubMoney ?? 0;
  const squadSaves: Promise<void>[] = [];

  // ── Debit buyer ────────────────────────────────────────────────────────────
  if (buyer.isPlayerClub) {
    newClubMoney -= fee;
    // Reduce the transfer budget allocation proportionally
    const currentTB = buyer.squad.finances?.transferBudget ?? 0;
    if (buyer.squad.finances) {
      squadSaves.push(
        saveService.saveSquad(saveId, buyer.leagueSlug, buyer.clubSlug, {
          ...buyer.squad,
          finances: { ...buyer.squad.finances, transferBudget: Math.max(0, currentTB - fee) },
        }),
      );
    }
  } else {
    // AI buyer: deduct from squad.finances.transferBudget
    if (buyer.squad.finances) {
      squadSaves.push(
        saveService.saveSquad(saveId, buyer.leagueSlug, buyer.clubSlug, {
          ...buyer.squad,
          finances: {
            ...buyer.squad.finances,
            transferBudget: Math.max(0, buyer.squad.finances.transferBudget - fee),
          },
        }),
      );
    }
  }

  // ── Credit seller ──────────────────────────────────────────────────────────
  if (seller.isPlayerClub) {
    newClubMoney += fee;
    // Save the updated squad (player has already been removed by squadsAfterAcceptedTransfer)
    squadSaves.push(
      saveService.saveSquad(saveId, seller.leagueSlug, seller.clubSlug, seller.squad),
    );
  } else {
    // AI seller: add fee to squad.finances.transferBudget
    if (seller.squad.finances) {
      squadSaves.push(
        saveService.saveSquad(saveId, seller.leagueSlug, seller.clubSlug, {
          ...seller.squad,
          finances: {
            ...seller.squad.finances,
            transferBudget: seller.squad.finances.transferBudget + fee,
          },
        }),
      );
    }
  }

  await Promise.all(squadSaves);
  return saveService.updateMeta(saveId, { clubMoney: newClubMoney });
}
