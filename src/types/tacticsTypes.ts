/** When the team starts applying pressure. */
export type PressingStyle = "low_block" | "mid_block" | "high_press";

/** Vertical position of the defensive block. */
export type DefensiveLine = "deep" | "normal" | "high";

/** Horizontal compactness of the team. */
export type TeamWidth = "narrow" | "normal" | "wide";

/** How the team progresses the ball. */
export type BuildUpStyle = "direct" | "balanced" | "possession";

/** Tactical configuration (behavior, not formation). Stored in save file. */
export interface TacticsConfig {
  pressing_style: PressingStyle;
  defensive_line: DefensiveLine;
  width: TeamWidth;
  build_up: BuildUpStyle;
  offside_trap: boolean;
}

export const DEFAULT_TACTICS: TacticsConfig = {
  pressing_style: "mid_block",
  defensive_line: "normal",
  width: "normal",
  build_up: "balanced",
  offside_trap: true,
} as const;

export const PRESSING_OPTIONS: { value: PressingStyle; label: string }[] = [
  { value: "low_block", label: "Low block" },
  { value: "mid_block", label: "Mid block" },
  { value: "high_press", label: "High press" },
];

export const DEFENSIVE_LINE_OPTIONS: { value: DefensiveLine; label: string }[] = [
  { value: "deep", label: "Deep" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
];

export const WIDTH_OPTIONS: { value: TeamWidth; label: string }[] = [
  { value: "narrow", label: "Narrow" },
  { value: "normal", label: "Normal" },
  { value: "wide", label: "Wide" },
];

export const BUILD_UP_OPTIONS: { value: BuildUpStyle; label: string }[] = [
  { value: "direct", label: "Direct" },
  { value: "balanced", label: "Balanced" },
  { value: "possession", label: "Possession" },
];

/** Full tactics save: config + formation + explicit starting lineup (playerIds in slot order). */
export interface TacticsSave extends TacticsConfig {
  formation: string;
  /** Ordered player IDs — index maps to formation slot index. May be shorter than 11 if not fully set. */
  lineup: string[];
}
