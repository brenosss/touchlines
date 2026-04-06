import type { MainRole } from "@/GameInterface/positionHelpers";

export type TransferBudgetTier = "low" | "mid" | "high";

export interface TransferNeed {
  position: MainRole;
  targetMin: number;
  targetMax: number;
  urgency: number;
  budgetTier: TransferBudgetTier;
}

export interface SquadMarketProfile {
  squadId: string;
  needs: TransferNeed[];
  lastUpdateDay: string;
}

export interface MarketState {
  shuffledTeamIds: string[];
  rotationIndex: number;
  profiles: Record<string, SquadMarketProfile>;
}
