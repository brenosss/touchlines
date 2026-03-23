/**
 * Position helpers — single source of truth for role categorisation and display.
 *
 * Detailed roles (CB, LB, CDM …) are used in formation selection and the engine.
 * Main roles (GK / Defender / Midfielder / Forward) are used everywhere else in the UI.
 */

export type MainRole = "GK" | "Defender" | "Midfielder" | "Forward";

/** Map every detailed position code to its main role. */
const MAIN_ROLE_MAP: Record<string, MainRole> = {
  GK:  "GK",
  CB:  "Defender", LB: "Defender", RB: "Defender", LWB: "Defender", RWB: "Defender",
  CDM: "Midfielder", DM: "Midfielder", CM: "Midfielder", CAM: "Midfielder",
  AM:  "Midfielder", LM: "Midfielder", RM: "Midfielder",
  LW:  "Forward", RW: "Forward", ST: "Forward", CF: "Forward",
};

/** Returns the main role for a detailed position code. Falls back to "Forward". */
export function getMainRole(pos: string): MainRole {
  return MAIN_ROLE_MAP[pos] ?? "Forward";
}

/** Short label for compact display (e.g. badge in squad list). */
export const MAIN_ROLE_ABBR: Record<MainRole, string> = {
  GK:         "GK",
  Defender:   "DEF",
  Midfielder: "MID",
  Forward:    "FWD",
};

/** Tailwind colour class per main role (and per detailed position for formation views). */
export function getPositionColor(pos: string): string {
  const main = getMainRole(pos);
  switch (main) {
    case "GK":         return "text-chart-4";
    case "Defender":   return "text-blue-400";
    case "Midfielder": return "text-primary";
    case "Forward":    return "text-destructive";
  }
}

/** Group label used to bucket players in squad / scout views. */
export function getPositionGroup(pos: string): string {
  const main = getMainRole(pos);
  switch (main) {
    case "GK":         return "Goalkeepers";
    case "Defender":   return "Defenders";
    case "Midfielder": return "Midfielders";
    case "Forward":    return "Forwards";
  }
}

/** Ordered section keys for squad / scout group rendering. */
export const POSITION_GROUP_ORDER = ["Goalkeepers", "Defenders", "Midfielders", "Forwards"] as const;
