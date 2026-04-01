import type { Squad } from "@/types/playerTypes";
import type { TrainingEvent } from "@/types/dayLogTypes";
import type { TrainingIntensity } from "@/types/developmentTypes";
import {
  DEFAULT_MIN_ENERGY_TO_TRAIN,
  DEFAULT_TRAINING_INTENSITY,
  trainingFatigueBias,
  trainingIntensityScale,
} from "@/types/developmentTypes";
import { ensureSeasonLog } from "@/Domain/advanceDay/seasonLog";

/** Subset of save meta needed to resolve training for a club. */
export type TrainingMetaSlice = {
  clubSlug: string;
  min_energy_to_train?: number;
  training_intensity?: TrainingIntensity;
};

export function resolveTrainingPolicy(meta: TrainingMetaSlice, squadClubSlug: string): {
  minEnergyToTrain: number;
  intensity: TrainingIntensity;
} {
  const userClub = squadClubSlug === meta.clubSlug;
  if (!userClub) {
    return {
      minEnergyToTrain: DEFAULT_MIN_ENERGY_TO_TRAIN,
      intensity: DEFAULT_TRAINING_INTENSITY,
    };
  }
  return {
    minEnergyToTrain: meta.min_energy_to_train ?? DEFAULT_MIN_ENERGY_TO_TRAIN,
    intensity: meta.training_intensity ?? DEFAULT_TRAINING_INTENSITY,
  };
}

export interface TrainingResult {
  event: TrainingEvent;
  updatedSquad: Squad;
}

export function buildTrainingEvent(
  squadId: string,
  squad: Squad,
  policy: { minEnergyToTrain: number; intensity: TrainingIntensity },
): TrainingResult {
  const scale = trainingIntensityScale(policy.intensity);
  const fatigue = trainingFatigueBias(policy.intensity);

  const eligible = squad.players.filter((p) => {
    const pl = ensureSeasonLog(p);
    return (pl.seasonLog?.fitness ?? 0) >= policy.minEnergyToTrain;
  });
  const trainingPool = eligible.slice(0, 11);

  const effects = trainingPool.map((p) => {
    const rawF = Math.random() * 2 - 0.5;
    const rawM = Math.random() * 2 - 0.5;
    const fitnessDelta = +((rawF * scale - fatigue * Math.random()).toFixed(1));
    const moraleDelta = +((rawM * scale).toFixed(1));
    return {
      playerId: String(p.id),
      name: p.name,
      fitnessDelta,
      moraleDelta,
    };
  });

  const effectMap = new Map(effects.map((e) => [e.playerId, e]));

  const updatedSquad: Squad = {
    ...squad,
    players: squad.players.map((p) => {
      const pl = ensureSeasonLog(p);
      const log = { ...pl.seasonLog! };
      const eff = effectMap.get(String(p.id));
      if (eff) {
        log.trainingSessions += 1;
        log.fitness = Math.min(100, Math.max(0, +(log.fitness + eff.fitnessDelta).toFixed(1)));
        log.morale = Math.min(100, Math.max(0, +(log.morale + eff.moraleDelta).toFixed(1)));
      }
      return { ...pl, seasonLog: log };
    }),
  };

  return { event: { kind: "training", squadId, effects }, updatedSquad };
}
