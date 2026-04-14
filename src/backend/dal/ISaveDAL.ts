import type { SaveMeta } from "@/backend/SaveService";
import type { Squad } from "@/types/playerTypes";
import type { SeasonArchive, SeasonData } from "@/types/calendarTypes";
import type { TransferRecord } from "@/types/transferTypes";
import type { StoredDayLog } from "@/types/dayLogTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import type { MarketState } from "@/types/transferMarketTypes";

export interface ISaveDAL {
  // ── Save meta ─────────────────────────────────────────────────────────────
  listSaves(): Promise<SaveMeta[]>;
  readMeta(saveId: string): Promise<SaveMeta | null>;
  writeMeta(meta: SaveMeta): Promise<void>;
  deleteSave(saveId: string): Promise<void>;

  // ── Season ────────────────────────────────────────────────────────────────
  readSeason(saveId: string): Promise<SeasonData | null>;
  writeSeason(saveId: string, season: SeasonData): Promise<void>;
  readSeasonArchive(saveId: string, year: number): Promise<SeasonArchive | null>;
  writeSeasonArchive(saveId: string, archive: SeasonArchive): Promise<void>;

  // ── Transfers ─────────────────────────────────────────────────────────────
  readTransfers(saveId: string): Promise<TransferRecord[]>;
  writeTransfers(saveId: string, transfers: TransferRecord[]): Promise<void>;
  readTransfersArchive(saveId: string, year: number): Promise<TransferRecord[] | null>;
  writeTransfersArchive(saveId: string, year: number, transfers: TransferRecord[]): Promise<void>;

  // ── Squads ────────────────────────────────────────────────────────────────
  readSquad(saveId: string, leagueSlug: string, clubSlug: string): Promise<Squad | null>;
  writeSquad(saveId: string, leagueSlug: string, clubSlug: string, squad: Squad): Promise<void>;
  squadExists(saveId: string, leagueSlug: string, clubSlug: string): Promise<boolean>;
  listLeagues(saveId: string): Promise<string[]>;
  listSquadsInLeague(saveId: string, leagueSlug: string): Promise<Squad[]>;
  listAllSquads(saveId: string): Promise<Squad[]>;

  // ── Tactics ───────────────────────────────────────────────────────────────
  readTactics(saveId: string): Promise<TacticsSave | null>;
  writeTactics(saveId: string, tactics: TacticsSave): Promise<void>;

  // ── Transfer market (AI needs + rotation) ─────────────────────────────────
  readMarket(saveId: string): Promise<MarketState | null>;
  writeMarket(saveId: string, market: MarketState): Promise<void>;

  // ── Day logs ──────────────────────────────────────────────────────────────
  readDayLog(saveId: string, date: string): Promise<StoredDayLog | null>;
  writeDayLog(saveId: string, date: string, log: StoredDayLog): Promise<void>;
}
