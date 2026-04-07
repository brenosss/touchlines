import type { PlayerStatsRecord } from "@/types/playerTypes";
import ROLES from "@/Data/roles.json";

/** Map main roles to a representative detailed role for stat-weight lookup. */
const MAIN_ROLE_TO_SPECIFIC: Record<string, string> = {
  Defender:   "CB",
  Midfielder: "CM",
  Forward:    "ST",
};

export type StatusLevel = 1 | 2 | 3 | 4 | 5;

/**
 * Roster player model: weighted overall, age, market value, wage, and status bands.
 */
export class Player {
  constructor(
    readonly overallRating: number,
    readonly age: number,
  ) {}

  static weightedScore(stats: PlayerStatsRecord, position: string): number {
    const lookupPos = MAIN_ROLE_TO_SPECIFIC[position] ?? position;
    const weights =
      (ROLES as Record<string, { attrWeights?: Record<string, number> }>)[lookupPos]
        ?.attrWeights ??
      (ROLES as Record<string, { attrWeights?: Record<string, number> }>)["CM"]
        ?.attrWeights ??
      {};
    let wSum = 0;
    let wTotal = 0;
    for (const [attr, val] of Object.entries(stats)) {
      const w = weights[attr] ?? 0;
      wSum += val * w;
      wTotal += w;
    }
    return wTotal > 0 ? wSum / wTotal : 5.0;
  }

  /** Form band from last 5 ratings average; empty list uses 6.0 baseline. */
  static formToStatus(recentRatings: number[]): StatusLevel {
    const avg =
      recentRatings.length > 0
        ? recentRatings.reduce((a, b) => a + b, 0) / recentRatings.length
        : 6.0;
    if (avg >= 7.5) return 5;
    if (avg >= 7.0) return 4;
    if (avg >= 6.5) return 3;
    if (avg >= 6.0) return 2;
    return 1;
  }

  static moraleToStatus(morale: number): StatusLevel {
    if (morale >= 85) return 5;
    if (morale >= 70) return 4;
    if (morale >= 50) return 3;
    if (morale >= 30) return 2;
    return 1;
  }

  /** `points` is the accumulated training score (0–5). Maps directly to intensity bands. */
  static trainingToStatus(points: number): StatusLevel {
    if (points > 4) return 5;
    if (points > 2) return 4;
    if (points > 1) return 3;
    if (points > 0) return 2;
    return 1;
  }

  /** Estimated value in millions of £ (float), before rounding to whole pounds. */
  get valueMillions(): number {
    const base = this.overallRating * this.overallRating * 0.8;
    const ageFactor =
      this.age <= 24 ? 1.3 : this.age <= 28 ? 1.0 : this.age <= 32 ? 0.7 : 0.4;
    return base * ageFactor;
  }

  /** Estimated transfer value in whole pounds. */
  get price(): number {
    return Math.round(this.valueMillions) * 1_000_000;
  }

  /** Short label for cards / lists (e.g. `"12.5M"`). */
  get priceLabel(): string {
    const v = this.valueMillions;
    if (v >= 100) return `${Math.round(v)}M`;
    return `${v.toFixed(1)}M`;
  }

  /** Weekly wage label (e.g. `"45k"`). */
  get salaryLabel(): string {
    const weekly = Math.round(this.overallRating * this.overallRating * 350);
    if (weekly >= 1000) return `${(weekly / 1000).toFixed(0)}k`;
    return `${weekly}`;
  }
}
