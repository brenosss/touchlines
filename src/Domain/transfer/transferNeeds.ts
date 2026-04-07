import { Player } from "@/Domain/Player";
import type { MainRole } from "@/GameInterface/positionHelpers";
import { getMainRole } from "@/GameInterface/positionHelpers";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import type { SquadMarketProfile, TransferNeed, TransferBudgetTier, SellCandidate } from "@/types/transferMarketTypes";

const MAIN_BANDS: MainRole[] = ["GK", "Defender", "Midfielder", "Forward"];

const BUDGET_HIGH = 50_000_000;
const BUDGET_MID = 15_000_000;
export const PRICE_CAP_MID = 40_000_000;
export const PRICE_CAP_LOW = 15_000_000;

export function defaultRng(): number {
  return Math.random();
}

export function playerOverallRating(player: RosterPlayer): number {
  return Player.weightedScore(player.stats, player.positions[0] ?? "CM");
}

export function teamAvgRating(squad: Squad): number {
  if (squad.players.length === 0) return 5;
  const sum = squad.players.reduce((s, p) => s + playerOverallRating(p), 0);
  return sum / squad.players.length;
}

export function budgetTierFromTransferBudget(transferBudget: number): TransferBudgetTier {
  if (transferBudget >= BUDGET_HIGH) return "high";
  if (transferBudget >= BUDGET_MID) return "mid";
  return "low";
}

function targetMaxForTier(teamAvg: number, tier: TransferBudgetTier, rng: () => number): number {
  switch (tier) {
    case "high":
      return teamAvg + 1.0 + rng() * 0.4;
    case "mid":
      return teamAvg + 0.6 + rng() * 0.3;
    case "low":
      return teamAvg + 0.3 + rng() * 0.2;
    default:
      return teamAvg + 0.3;
  }
}

function playersInBand(squad: Squad, band: MainRole): RosterPlayer[] {
  return squad.players.filter((p) => getMainRole(p.positions[0] ?? "CM") === band);
}

/**
 * Generates transfer needs for a squad. Optional rng for tests / deterministic runs.
 */
export function generateTransferNeeds(
  squad: Squad,
  currentDate: string,
  rng: () => number = defaultRng,
): SquadMarketProfile {
  const teamAvg = teamAvgRating(squad);
  const transferBudget = squad.finances?.transferBudget ?? 0;
  const tier = budgetTierFromTransferBudget(transferBudget);
  const needs: TransferNeed[] = [];

  for (const band of MAIN_BANDS) {
    const players = playersInBand(squad, band);
    const count = players.length;
    const avg =
      count > 0
        ? players.reduce((s, p) => s + playerOverallRating(p), 0) / count
        : 0;

    let urgency = 0.2;
    if (count < 2) urgency = 1.0;
    else if (avg < teamAvg - 0.3) urgency = 0.6;

    urgency += (rng() - 0.5) * 0.15;
    urgency = Math.max(0, Math.min(1, urgency));

    if (urgency < 0.3) continue;

    const targetMin = teamAvg - 0.3 + (rng() - 0.5) * 0.1;
    const targetMax = targetMaxForTier(teamAvg, tier, rng);

    needs.push({
      position: band,
      targetMin,
      targetMax,
      urgency,
      budgetTier: tier,
    });
  }

  return {
    squadId: squad.id,
    needs,
    sellList: [],
    lastUpdateDay: currentDate,
  };
}

function priceCapForTier(tier: TransferBudgetTier): number | null {
  if (tier === "high") return null;
  if (tier === "mid") return PRICE_CAP_MID;
  return PRICE_CAP_LOW;
}

export function playerMatchesBand(player: RosterPlayer, band: MainRole): boolean {
  return getMainRole(player.positions[0] ?? "CM") === band;
}

/**
 * All players from other squads that fit the need (rating band + price cap).
 * `excludeSellerSquadId` excludes a squad from selling (e.g. human player club in AI market).
 */
export function findCandidates(
  need: TransferNeed,
  allSquads: Squad[],
  buyerSquadId: string,
  excludeSellerSquadId?: string | null,
): RosterPlayer[] {
  const cap = priceCapForTier(need.budgetTier);
  const out: RosterPlayer[] = [];

  for (const squad of allSquads) {
    if (squad.id === buyerSquadId) continue;
    if (excludeSellerSquadId && squad.id === excludeSellerSquadId) continue;
    for (const player of squad.players) {
      if (!playerMatchesBand(player, need.position)) continue;
      const rating = playerOverallRating(player);
      if (rating < need.targetMin || rating > need.targetMax) continue;
      const price = new Player(rating, player.age).price;
      if (cap != null && price > cap) continue;
      out.push(player);
    }
  }
  return out;
}

/**
 * Score a transfer candidate for a buyer's need.
 * `sellerSellList` is the seller's current sell list — listed players get a scoring boost.
 */
export function scoreCandidate(
  player: RosterPlayer,
  need: TransferNeed,
  fee: number,
  buyerTransferBudget: number,
  rng: () => number = defaultRng,
  sellerSellList: SellCandidate[] = [],
): number {
  const rating = playerOverallRating(player);
  const targetMid = (need.targetMin + need.targetMax) / 2;
  const fit = 1 - Math.abs(rating - targetMid) / 2;

  let priceScore = 0.3;
  if (fee <= buyerTransferBudget / 3) priceScore = 1.0;
  else if (fee <= buyerTransferBudget / 1.5) priceScore = 0.7;

  let ageScore = 0.4;
  if (player.age < 24) ageScore = 1.0;
  else if (player.age < 28) ageScore = 0.85;
  else if (player.age < 32) ageScore = 0.65;

  const sellEntry = sellerSellList.find((c) => c.playerId === player.id);
  const sellScore = sellEntry ? sellEntry.priority : 0;

  const noise = (rng() - 0.5) * 0.05;
  return fit * 0.35 + priceScore * 0.2 + ageScore * 0.15 + sellScore * 0.25 + noise;
}

export function findSquadContainingPlayer(
  playerId: string,
  allSquads: Squad[],
): Squad | null {
  for (const s of allSquads) {
    if (s.players.some((p) => p.id === playerId)) return s;
  }
  return null;
}

export interface TransferAttemptResult {
  player: RosterPlayer;
  sellerSquad: Squad;
  buyerSquad: Squad;
  fee: number;
  /** Need this attempt tried to fill (remove from profile after success). */
  fulfilledNeed: TransferNeed;
}

/**
 * Picks highest-urgency need, scores candidates, returns best bid if buyer can afford fee.
 * `sellerSellLists` maps squad id → sell list for sell-score boosting during scoring.
 */
export function processTeamTransferAttempt(
  buyerSquad: Squad,
  profile: SquadMarketProfile | null,
  allSquads: Squad[],
  rng: () => number = defaultRng,
  excludePlayerClubSquadId?: string | null,
  sellerSellLists: Record<string, SellCandidate[]> = {},
): TransferAttemptResult | null {
  if (!profile?.needs.length) return null;

  const buyerBudget = buyerSquad.finances?.transferBudget ?? 0;
  const need = [...profile.needs].sort((a, b) => b.urgency - a.urgency)[0]!;
  const candidates = findCandidates(need, allSquads, buyerSquad.id, excludePlayerClubSquadId);
  if (candidates.length === 0) return null;

  const squadByPlayerId = new Map<string, string>();
  for (const s of allSquads) {
    for (const p of s.players) squadByPlayerId.set(p.id, s.id);
  }

  let best: { player: RosterPlayer; score: number; fee: number } | null = null;
  for (const player of candidates) {
    const rating = playerOverallRating(player);
    const fairPrice = new Player(rating, player.age).price;
    const fee = Math.round(fairPrice * (0.9 + rng() * 0.25));
    if (fee > buyerBudget) continue;
    const sellerSquadId = squadByPlayerId.get(player.id) ?? "";
    const sellList = sellerSellLists[sellerSquadId] ?? [];
    const score = scoreCandidate(player, need, fee, buyerBudget, rng, sellList);
    if (!best || score > best.score) best = { player, score, fee };
  }
  if (!best) return null;

  const sellerSquad = findSquadContainingPlayer(best.player.id, allSquads);
  if (!sellerSquad || sellerSquad.id === buyerSquad.id) return null;

  return {
    player: best.player,
    sellerSquad,
    buyerSquad: buyerSquad,
    fee: best.fee,
    fulfilledNeed: need,
  };
}
