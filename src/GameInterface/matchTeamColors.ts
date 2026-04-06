import type { CSSProperties } from "react";
import type { Squad } from "@/types/playerTypes";

/** Default accents when squad JSON has no colors (legacy / missing). */
export const FALLBACK_HOME_ACCENT = "#22c55e";
export const FALLBACK_AWAY_ACCENT = "#3b82f6";

export function squadPrimaryColor(squad: Squad | null, fallback: string): string {
  const c = squad?.colors?.[0];
  return typeof c === "string" && c.length > 0 ? c : fallback;
}

/** Subtle pill background using team color. */
export function tacticPillStyle(accentHex: string): CSSProperties {
  return {
    color: accentHex,
    backgroundColor: `color-mix(in srgb, ${accentHex} 18%, transparent)`,
    borderColor: `color-mix(in srgb, ${accentHex} 45%, transparent)`,
  };
}
