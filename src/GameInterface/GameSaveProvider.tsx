import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { SaveMeta } from "@/backend/SaveService";
import type { TrainingIntensity } from "@/types/developmentTypes";
import { DEFAULT_MIN_ENERGY_TO_TRAIN, DEFAULT_TRAINING_INTENSITY } from "@/types/developmentTypes";
import { loadSession, saveSession, type GameSession } from "@/GameInterface/gameSession";
import type { Fixture, SeasonData } from "@/types/calendarTypes";
import type { Squad } from "@/types/playerTypes";

export type GameSaveApiResponse = SaveMeta & { season?: SeasonData };

export interface GameSaveContextValue {
  session: GameSession | null;
  squad: Squad | null;
  save: GameSaveApiResponse | null;
  loading: boolean;
  /** Calendar from the loaded save (empty if no season). */
  fixtures: Fixture[];
  /** Best-known sim date from save or session. */
  currentDate: string;
  /** Refetch save JSON + club squad; syncs `clubMoney`, tactics fields, and session storage. */
  refresh: () => Promise<void>;
  /** Persist and broadcast session updates (e.g. after tactics APIs that already wrote to disk). */
  mergeSession: (patch: Partial<GameSession>) => void;
}

const GameSaveContext = createContext<GameSaveContextValue | null>(null);

function sessionFromSaveJson(s: GameSession, raw: GameSaveApiResponse): GameSession {
  return {
    ...s,
    clubMoney: raw.clubMoney ?? s.clubMoney,
    currentDate: raw.currentDate ?? s.currentDate,
    formation: raw.formation ?? s.formation,
    pressing_style: raw.pressing_style ?? s.pressing_style,
    defensive_line: raw.defensive_line ?? s.defensive_line,
    width: raw.width ?? s.width,
    build_up: raw.build_up ?? s.build_up,
    offside_trap: raw.offside_trap !== undefined ? raw.offside_trap : s.offside_trap,
    min_energy_to_train:
      raw.min_energy_to_train != null
        ? Math.min(100, Math.max(0, Number(raw.min_energy_to_train)))
        : (s.min_energy_to_train ?? DEFAULT_MIN_ENERGY_TO_TRAIN),
    training_intensity:
      (raw.training_intensity as TrainingIntensity | undefined) ??
      s.training_intensity ??
      DEFAULT_TRAINING_INTENSITY,
  };
}

export function GameSaveProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<GameSession | null>(() => loadSession());
  const [squad, setSquad] = useState<Squad | null>(null);
  const [save, setSave] = useState<GameSaveApiResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const mergeSession = useCallback((patch: Partial<GameSession>) => {
    setSession((prev) => {
      const base = prev ?? loadSession();
      if (!base) return null;
      const next = { ...base, ...patch } as GameSession;
      saveSession(next);
      return next;
    });
  }, []);

  const refresh = useCallback(async () => {
    const s = loadSession();
    if (!s) {
      setSession(null);
      setSquad(null);
      setSave(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [saveRes, squadRes] = await Promise.all([
        fetch(`/api/saves/${s.saveId}`),
        fetch(`/api/saves/${s.saveId}/squad/${s.leagueSlug}/${s.clubSlug}`),
      ]);

      const saveJson = saveRes.ok ? ((await saveRes.json()) as GameSaveApiResponse) : null;
      const squadJson = squadRes.ok ? ((await squadRes.json()) as Squad) : null;

      let nextSession = s;
      if (saveJson) {
        nextSession = sessionFromSaveJson(s, saveJson);
        saveSession(nextSession);
      }
      setSession(nextSession);
      setSave(saveJson);
      setSquad(squadJson);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const fixtures = useMemo(() => save?.season?.calendar ?? [], [save]);
  const currentDate = useMemo(
    () => save?.currentDate ?? session?.currentDate ?? "",
    [save?.currentDate, session?.currentDate],
  );

  const value = useMemo(
    (): GameSaveContextValue => ({
      session,
      squad,
      save,
      loading,
      fixtures,
      currentDate,
      refresh,
      mergeSession,
    }),
    [session, squad, save, loading, fixtures, currentDate, refresh, mergeSession],
  );

  return <GameSaveContext.Provider value={value}>{children}</GameSaveContext.Provider>;
}

export function useGameSave(): GameSaveContextValue {
  const ctx = useContext(GameSaveContext);
  if (!ctx) {
    throw new Error("useGameSave must be used within GameSaveProvider");
  }
  return ctx;
}
