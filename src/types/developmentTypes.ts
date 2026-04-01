/** Squad training policy (persisted on save meta). */

export type TrainingIntensity = "light" | "normal" | "heavy";

export const DEFAULT_MIN_ENERGY_TO_TRAIN = 60;

export const DEFAULT_TRAINING_INTENSITY: TrainingIntensity = "normal";

/** Scales random training deltas; heavy trains harder but costs a bit more sharpness. */
export function trainingIntensityScale(intensity: TrainingIntensity): number {
  switch (intensity) {
    case "light":
      return 0.72;
    case "heavy":
      return 1.28;
    default:
      return 1;
  }
}

/** Extra fatigue (negative fitness bias) from intense sessions. */
export function trainingFatigueBias(intensity: TrainingIntensity): number {
  switch (intensity) {
    case "light":
      return 0.15;
    case "heavy":
      return 0.55;
    default:
      return 0.32;
  }
}
