import { randomUUID } from "crypto";
import { readdir } from "fs/promises";
import { FileSystemDAL } from "@/backend/dal/FileSystemDAL";
import { generateCalendar, generateRestDays, parseSeasonDates } from "@/Domain/season";
import { DEFAULT_TACTICS } from "@/types/tacticsTypes";
import type { TacticsConfig, TacticsSave } from "@/types/tacticsTypes";
import type { SeasonArchive, SeasonData } from "@/types/calendarTypes";
import type { Squad } from "@/types/playerTypes";
import { emptySeasonLog } from "@/types/playerTypes";
import type { TransferRecord } from "@/types/transferTypes";
import type { TrainingIntensity } from "@/types/developmentTypes";
import type { MarketState } from "@/types/transferMarketTypes";
import { DEFAULT_MIN_ENERGY_TO_TRAIN, DEFAULT_TRAINING_INTENSITY } from "@/types/developmentTypes";
import type { StoredDayEvent, StoredDayLog, DayLog, TransferEvent } from "@/types/dayLogTypes";
import { squadFileStemFromClubParam } from "@/backend/squadIdResolve";

const DATA_DIR = new URL("../Data", import.meta.url).pathname;

let leagueStandingsByLeague: Map<string, Array<{ squadId: string; slug?: string }>> | null = null;

async function standingsMapFromDisk(): Promise<Map<string, Array<{ squadId: string; slug?: string }>>> {
  if (leagueStandingsByLeague) return leagueStandingsByLeague;
  const file = Bun.file(`${DATA_DIR}/leagueData.json`);
  if (!(await file.exists())) {
    leagueStandingsByLeague = new Map();
    return leagueStandingsByLeague;
  }
  const leagues = (await file.json()) as Array<{
    slug: string;
    standings?: Array<{ squadId: string; slug?: string }>;
  }>;
  leagueStandingsByLeague = new Map(leagues.map((l) => [l.slug, l.standings ?? []]));
  return leagueStandingsByLeague;
}

async function resolveSquadFileStem(leagueSlug: string, clubParam: string): Promise<string | null> {
  const map = await standingsMapFromDisk();
  return squadFileStemFromClubParam(map.get(leagueSlug), clubParam);
}

// ── SaveMeta: the light metadata stored in {saveId}.json ────────────────────

export interface SaveMeta {
  id:         string;
  name:       string;
  createdAt:  string;
  updatedAt:  string;
  leagueSlug: string;
  leagueName: string;
  clubId:     string;
  clubName:   string;
  clubColors: [string, string];
  clubMoney:  number;
  formation?: string;
  pressing_style?: TacticsConfig["pressing_style"];
  defensive_line?: TacticsConfig["defensive_line"];
  width?:          TacticsConfig["width"];
  build_up?:       TacticsConfig["build_up"];
  offside_trap?:   boolean;
  /** Current in-game date "YYYY-MM-DD". Advances as matches are played. */
  currentDate?: string;
  /** Minimum fitness (0–100) for a player to participate in a training day. */
  min_energy_to_train?: number;
  /** Training load for your club’s sessions (advance-day simulation). */
  training_intensity?: TrainingIntensity;
}

// ── SaveService ──────────────────────────────────────────────────────────────

export class SaveService {
  private readonly dal = new FileSystemDAL();

  // ── Meta ───────────────────────────────────────────────────────────────────

  listSaves(): Promise<SaveMeta[]> {
    return this.dal.listSaves();
  }

  getMeta(saveId: string): Promise<SaveMeta | null> {
    return this.dal.readMeta(saveId);
  }

  async updateMeta(
    saveId: string,
    patch: Partial<Omit<SaveMeta, "id" | "createdAt">>,
  ): Promise<SaveMeta> {
    const meta = await this.dal.readMeta(saveId);
    if (!meta) throw new Error(`Save not found: ${saveId}`);
    const updated: SaveMeta = {
      ...meta,
      ...patch,
      id:        meta.id,
      createdAt: meta.createdAt,
      updatedAt: new Date().toISOString(),
    };
    await this.dal.writeMeta(updated);
    return updated;
  }

  deleteSave(saveId: string): Promise<void> {
    return this.dal.deleteSave(saveId);
  }

  // ── Season ─────────────────────────────────────────────────────────────────

  async getSeason(saveId: string): Promise<SeasonData | null> {
    // Try the dedicated season.json first
    const season = await this.dal.readSeason(saveId);
    if (season) return season;

    // Migration: old saves have season embedded in meta.json — extract and promote
    const raw = await this.dal.readMeta(saveId) as unknown as Record<string, unknown>;
    const embedded = raw?.season as SeasonData | undefined;
    if (embedded) {
      await this.dal.writeSeason(saveId, embedded);
      // Strip season from meta so the main file stays light going forward
      const { season: _removed, ...cleanMeta } = raw;
      await this.dal.writeMeta(cleanMeta as unknown as SaveMeta);
      return embedded;
    }
    return null;
  }

  writeSeason(saveId: string, season: SeasonData): Promise<void> {
    return this.dal.writeSeason(saveId, season);
  }

  readSeasonArchive(saveId: string, year: number): Promise<SeasonArchive | null> {
    return this.dal.readSeasonArchive(saveId, year);
  }

  writeSeasonArchive(saveId: string, archive: SeasonArchive): Promise<void> {
    return this.dal.writeSeasonArchive(saveId, archive);
  }

  // ── Tactics ────────────────────────────────────────────────────────────────

  async getTactics(saveId: string): Promise<TacticsSave | null> {
    const tactics = await this.dal.readTactics(saveId);
    if (tactics) return tactics;

    // Migration: build from SaveMeta tactic fields
    const meta = await this.dal.readMeta(saveId);
    if (!meta) return null;
    const migrated: TacticsSave = {
      formation:      meta.formation      ?? "4-3-3",
      pressing_style: meta.pressing_style ?? DEFAULT_TACTICS.pressing_style,
      defensive_line: meta.defensive_line ?? DEFAULT_TACTICS.defensive_line,
      width:          meta.width          ?? DEFAULT_TACTICS.width,
      build_up:       meta.build_up       ?? DEFAULT_TACTICS.build_up,
      offside_trap:   meta.offside_trap   ?? DEFAULT_TACTICS.offside_trap,
      lineup:         [],
    };
    await this.dal.writeTactics(saveId, migrated);
    return migrated;
  }

  saveTactics(saveId: string, tactics: TacticsSave): Promise<void> {
    return this.dal.writeTactics(saveId, tactics);
  }

  getMarket(saveId: string): Promise<MarketState | null> {
    return this.dal.readMarket(saveId);
  }

  saveMarket(saveId: string, market: MarketState): Promise<void> {
    return this.dal.writeMarket(saveId, market);
  }

  // ── Transfers ──────────────────────────────────────────────────────────────

  getTransfers(saveId: string): Promise<TransferRecord[]> {
    return this.dal.readTransfers(saveId);
  }

  async appendTransfer(saveId: string, record: TransferRecord): Promise<TransferRecord[]> {
    const existing = await this.dal.readTransfers(saveId);
    const updated  = [...existing, record];
    await this.dal.writeTransfers(saveId, updated);
    return updated;
  }

  /** Replace the active transfer log (e.g. clear to `[]` after archiving a season). */
  writeTransfers(saveId: string, transfers: TransferRecord[]): Promise<void> {
    return this.dal.writeTransfers(saveId, transfers);
  }

  readTransfersArchive(saveId: string, year: number): Promise<TransferRecord[] | null> {
    return this.dal.readTransfersArchive(saveId, year);
  }

  writeTransfersArchive(saveId: string, year: number, transfers: TransferRecord[]): Promise<void> {
    return this.dal.writeTransfersArchive(saveId, year, transfers);
  }

  // ── Squads ─────────────────────────────────────────────────────────────────

  async getSquad(saveId: string, leagueSlug: string, clubSlug: string): Promise<Squad | null> {
    let s = await this.dal.readSquad(saveId, leagueSlug, clubSlug);
    if (s) return s;
    const stem = await resolveSquadFileStem(leagueSlug, clubSlug);
    if (stem && stem !== clubSlug) s = await this.dal.readSquad(saveId, leagueSlug, stem);
    return s ?? null;
  }

  async saveSquad(saveId: string, leagueSlug: string, clubSlug: string, squad: Squad): Promise<void> {
    const stem = (await resolveSquadFileStem(leagueSlug, clubSlug)) ?? clubSlug;
    return this.dal.writeSquad(saveId, leagueSlug, stem, squad);
  }

  async squadExists(saveId: string, leagueSlug: string, clubSlug: string): Promise<boolean> {
    if (await this.dal.squadExists(saveId, leagueSlug, clubSlug)) return true;
    const stem = await resolveSquadFileStem(leagueSlug, clubSlug);
    if (stem && stem !== clubSlug) return this.dal.squadExists(saveId, leagueSlug, stem);
    return false;
  }

  getSquadsInLeague(saveId: string, leagueSlug: string): Promise<Squad[]> {
    return this.dal.listSquadsInLeague(saveId, leagueSlug);
  }

  getAllSquads(saveId: string): Promise<Squad[]> {
    return this.dal.listAllSquads(saveId);
  }

  /**
   * Resolve a squad reference to league + club file slug.
   * Supports legacy `leagueSlug_clubSlug` ids and internal ids (e.g. `squad__001`) via squad JSON + save layout.
   */
  async resolveSquadId(saveId: string, squadId: string): Promise<{ leagueSlug: string; clubSlug: string } | null> {
    const leagues = await this.dal.listLeagues(saveId);
    leagues.sort((a, b) => b.length - a.length);
    for (const league of leagues) {
      const prefix = league + "_";
      if (squadId.startsWith(prefix)) {
        const clubSlug = squadId.slice(prefix.length);
        if (await this.dal.squadExists(saveId, league, clubSlug)) {
          return { leagueSlug: league, clubSlug };
        }
      }
    }
    const all = await this.dal.listAllSquads(saveId);
    for (const s of all) {
      if (s.id !== squadId) continue;
      if (s.leagueSlug && s.slug) return { leagueSlug: s.leagueSlug, clubSlug: s.slug };
    }
    return null;
  }

  // ── Day logs ───────────────────────────────────────────────────────────────

  getDayLog(saveId: string, date: string): Promise<StoredDayLog | null> {
    return this.dal.readDayLog(saveId, date);
  }

  writeDayLog(saveId: string, date: string, log: StoredDayLog): Promise<void> {
    return this.dal.writeDayLog(saveId, date, log);
  }

  async appendDayEvent(saveId: string, date: string, event: StoredDayEvent): Promise<void> {
    const existing = await this.dal.readDayLog(saveId, date);
    const log: StoredDayLog = existing ?? { saveId, date, events: [] };
    log.events.push(event);
    await this.dal.writeDayLog(saveId, date, log);
  }

  /** Read a stored day log and resolve TransferRefs → full TransferEvents. */
  async resolveDayLog(saveId: string, date: string): Promise<DayLog | null> {
    const stored = await this.dal.readDayLog(saveId, date);
    if (!stored) return null;

    const transfers   = await this.dal.readTransfers(saveId);
    const transferMap = new Map(transfers.map((t) => [t.id, t]));

    const events = stored.events
      .map((e): DayLog["events"][number] | null => {
        if (e.kind !== "transfer_ref") return e;
        const rec = transferMap.get(e.transferId);
        if (!rec) return null;
        const te: TransferEvent = {
          kind:        "transfer",
          transferId:  rec.id,
          playerId:    rec.playerId,
          playerName:  rec.playerName,
          fromSquadId: rec.fromSquadId,
          toSquadId:   rec.toSquadId,
          fee:         rec.fee,
          status:      rec.status,
          reason:      rec.reason,
        };
        return te;
      })
      .filter((e): e is NonNullable<typeof e> => e !== null);

    return { saveId, date, events };
  }

  // ── Create save ────────────────────────────────────────────────────────────

  async createSave(body: {
    leagueSlug: string;
    leagueName: string;
    clubId:     string;
    clubName:   string;
    clubColors: [string, string];
    clubMoney:  number;
    formation?:      string;
    pressing_style?: TacticsConfig["pressing_style"];
    defensive_line?: TacticsConfig["defensive_line"];
    width?:          TacticsConfig["width"];
    build_up?:       TacticsConfig["build_up"];
    offside_trap?:   boolean;
  }): Promise<SaveMeta> {
    const id  = randomUUID();
    const now = new Date().toISOString();

    // Generate season calendar
    let season: SeasonData | undefined;
    try {
      const leagueFile = Bun.file(`${DATA_DIR}/leagueData.json`);
      const leagues = (await leagueFile.json()) as Array<{
        slug: string;
        season: string;
        standings: Array<{ squadId: string }>;
      }>;
      const league = leagues.find((l) => l.slug === body.leagueSlug);
      if (league) {
        const teamIds = league.standings.map((s) => s.squadId);
        const { year, start, end } = parseSeasonDates(league.season);
        const calendar = generateCalendar(league.slug, teamIds, start, end);
        season = { year, start, end, calendar, restDays: generateRestDays(calendar) };
      }
    } catch { /* non-fatal: save created without calendar if data is missing */ }

    const meta: SaveMeta = {
      id,
      name:        body.clubName ?? "Unnamed Save",
      createdAt:   now,
      updatedAt:   now,
      leagueSlug:  body.leagueSlug,
      leagueName:  body.leagueName,
      clubId:      body.clubId,
      clubName:    body.clubName,
      clubColors:  body.clubColors,
      clubMoney:   body.clubMoney ?? 0,
      formation:      body.formation      ?? "4-3-3",
      pressing_style: body.pressing_style ?? DEFAULT_TACTICS.pressing_style,
      defensive_line: body.defensive_line ?? DEFAULT_TACTICS.defensive_line,
      width:          body.width          ?? DEFAULT_TACTICS.width,
      build_up:       body.build_up       ?? DEFAULT_TACTICS.build_up,
      offside_trap:   body.offside_trap   ?? DEFAULT_TACTICS.offside_trap,
      currentDate: season?.start,
      min_energy_to_train: DEFAULT_MIN_ENERGY_TO_TRAIN,
      training_intensity: DEFAULT_TRAINING_INTENSITY,
    };

    await this.dal.writeMeta(meta);
    if (season) await this.dal.writeSeason(id, season);

    // Copy all squads from global Data/squads/ into the save-local directory
    const squadsRootSrc = `${DATA_DIR}/squads`;
    const leagues = (await readdir(squadsRootSrc, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    const squadGlob = new Bun.Glob("*.json");
    let copied = 0;

    for (const league of leagues) {
      const srcDir = `${squadsRootSrc}/${league}`;
      for await (const p of squadGlob.scan(srcDir)) {
        const raw   = (await Bun.file(`${srcDir}/${p}`).json()) as Squad;
        const squad: Squad = {
          ...raw,
          players: raw.players.map((pl) => ({
            ...pl,
            seasonLog: pl.seasonLog ?? emptySeasonLog(),
          })),
        };
        const clubSlug = p.replace(".json", "");
        await this.dal.writeSquad(id, league, clubSlug, squad);
        copied++;
      }
    }

    if (copied === 0) throw new Error("no squads found to copy");

    return meta;
  }
}

export const saveService = new SaveService();
