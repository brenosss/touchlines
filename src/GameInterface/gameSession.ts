import { DEFAULT_TACTICS } from "@/types/tacticsTypes";
import type { TacticsConfig, TacticsSave } from "@/types/tacticsTypes";

const STORAGE_KEY = "futsim:session";

export interface GameSession extends TacticsConfig {
  saveId: string;
  leagueSlug: string;
  leagueName: string;
  clubSlug: string;
  clubName: string;
  clubColors: [string, string];
  clubMoney: number;
  /** Formation id (e.g. "4-3-3"). Persisted in save file. */
  formation: string;
  /** Current in-game date "YYYY-MM-DD". */
  currentDate?: string;
}

function sessionFromSave(save: Record<string, unknown>): GameSession {
  return {
    saveId: save.id as string,
    leagueSlug: save.leagueSlug as string,
    leagueName: save.leagueName as string,
    clubSlug: save.clubSlug as string,
    clubName: save.clubName as string,
    clubColors: save.clubColors as [string, string],
    clubMoney: (save.clubMoney as number) ?? 0,
    formation: (save.formation as string) ?? "4-3-3",
    currentDate: save.currentDate as string | undefined,
    pressing_style: (save.pressing_style as TacticsConfig["pressing_style"]) ?? DEFAULT_TACTICS.pressing_style,
    defensive_line: (save.defensive_line as TacticsConfig["defensive_line"]) ?? DEFAULT_TACTICS.defensive_line,
    width: (save.width as TacticsConfig["width"]) ?? DEFAULT_TACTICS.width,
    build_up: (save.build_up as TacticsConfig["build_up"]) ?? DEFAULT_TACTICS.build_up,
    offside_trap: save.offside_trap !== undefined ? (save.offside_trap as boolean) : DEFAULT_TACTICS.offside_trap,
  };
}

export function saveSession(session: GameSession) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function loadSession(): GameSession | null {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed.saveId) return null;
    if (!parsed.formation) parsed.formation = "4-3-3";
    if (parsed.pressing_style == null) parsed.pressing_style = DEFAULT_TACTICS.pressing_style;
    if (parsed.defensive_line == null) parsed.defensive_line = DEFAULT_TACTICS.defensive_line;
    if (parsed.width == null) parsed.width = DEFAULT_TACTICS.width;
    if (parsed.build_up == null) parsed.build_up = DEFAULT_TACTICS.build_up;
    if (parsed.offside_trap == null) parsed.offside_trap = DEFAULT_TACTICS.offside_trap;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    return parsed as unknown as GameSession;
  } catch {
    return null;
  }
}

export function updateSessionCurrentDate(currentDate: string) {
  const session = loadSession();
  if (!session) return;
  saveSession({ ...session, currentDate });
}

export function updateSessionMoney(clubMoney: number) {
  const session = loadSession();
  if (!session) return;
  saveSession({ ...session, clubMoney });
}

export function clearSession() {
  localStorage.removeItem(STORAGE_KEY);
}

export function requireSession(): GameSession {
  const session = loadSession();
  if (!session) {
    window.location.href = "/";
    throw new Error("No active game session");
  }
  return session;
}

export async function createGameSave(data: {
  leagueSlug: string;
  leagueName: string;
  clubSlug: string;
  clubName: string;
  clubColors: [string, string];
  clubMoney: number;
}): Promise<GameSession> {
  const res = await fetch("/api/saves", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const save = await res.json();
  const session = sessionFromSave(save);
  saveSession(session);
  return session;
}

export async function loadGameSave(saveId: string): Promise<GameSession> {
  const res = await fetch(`/api/saves/${saveId}`);
  if (!res.ok) throw new Error("Save not found");
  const save = await res.json();
  const session = sessionFromSave(save);
  saveSession(session);
  return session;
}

/** Update formation in the tactics file and in the current session. */
export async function updateSaveFormation(saveId: string, formation: string): Promise<GameSession> {
  const res = await fetch(`/api/saves/${saveId}/tactics`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ formation }),
  });
  if (!res.ok) throw new Error("Failed to update formation");
  const tactics = await res.json() as TacticsSave;
  const session = loadSession();
  if (!session) throw new Error("No session");
  const updated = { ...session, formation: tactics.formation };
  saveSession(updated);
  return updated;
}

/** Update tactics in the tactics file and in the current session. */
export async function updateSaveTactics(
  saveId: string,
  tactics: Partial<TacticsConfig>
): Promise<GameSession> {
  const res = await fetch(`/api/saves/${saveId}/tactics`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(tactics),
  });
  if (!res.ok) throw new Error("Failed to update tactics");
  const saved = await res.json() as TacticsSave;
  const session = loadSession();
  if (!session) throw new Error("No session");
  const updated: GameSession = {
    ...session,
    pressing_style: saved.pressing_style,
    defensive_line: saved.defensive_line,
    width:          saved.width,
    build_up:       saved.build_up,
    offside_trap:   saved.offside_trap,
  };
  saveSession(updated);
  return updated;
}

/** Persist formation + tactics + lineup to the tactics file and update session. */
export async function saveFormationAndTactics(
  saveId: string,
  config: { formation: string; lineup?: string[] } & TacticsConfig
): Promise<GameSession> {
  const res = await fetch(`/api/saves/${saveId}/tactics`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error("Failed to save");
  const saved = await res.json() as TacticsSave;
  const session = loadSession();
  if (!session) throw new Error("No session");
  const updated: GameSession = {
    ...session,
    formation:      saved.formation,
    pressing_style: saved.pressing_style,
    defensive_line: saved.defensive_line,
    width:          saved.width,
    build_up:       saved.build_up,
    offside_trap:   saved.offside_trap,
  };
  saveSession(updated);
  return updated;
}

/** Persist current simulation date ("YYYY-MM-DD") to the save file. */
export async function updateSaveCurrentDate(saveId: string, currentDate: string): Promise<void> {
  await fetch(`/api/saves/${saveId}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ currentDate }),
  });
}

export async function deleteGameSave(saveId: string): Promise<void> {
  await fetch(`/api/saves/${saveId}`, { method: "DELETE" });
  const current = loadSession();
  if (current?.saveId === saveId) {
    clearSession();
  }
}
