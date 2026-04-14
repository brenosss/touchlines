import type { ISaveDAL } from "@/backend/dal/ISaveDAL";
import type { SaveMeta } from "@/backend/SaveService";
import type { Squad } from "@/types/playerTypes";
import type { SeasonArchive, SeasonData } from "@/types/calendarTypes";
import type { TransferRecord } from "@/types/transferTypes";
import type { StoredDayLog } from "@/types/dayLogTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import type { MarketState } from "@/types/transferMarketTypes";
import { mkdir, readdir, rm, unlink } from "fs/promises";

const SAVES_DIR = new URL("../../Data/saves", import.meta.url).pathname;

function metaPath(saveId: string)      { return `${SAVES_DIR}/${saveId}.json`; }
function seasonPath(saveId: string)    { return `${SAVES_DIR}/${saveId}/season.json`; }
function seasonArchivePath(saveId: string, year: number) {
  return `${SAVES_DIR}/${saveId}/seasons/${year}/season.json`;
}
function transfersPath(saveId: string) { return `${SAVES_DIR}/${saveId}/transfers.json`; }
function transfersArchivePath(saveId: string, year: number) {
  return `${SAVES_DIR}/${saveId}/seasons/${year}/transfers.json`;
}
function squadPath(saveId: string, league: string, club: string) {
  return `${SAVES_DIR}/${saveId}/squads/${league}/${club}.json`;
}
function tacticsPath(saveId: string)    { return `${SAVES_DIR}/${saveId}/tactics.json`; }
function marketPath(saveId: string)      { return `${SAVES_DIR}/${saveId}/market.json`; }
function dayLogPath(saveId: string, date: string) {
  const [yyyy, mm] = date.split("-");
  return `${SAVES_DIR}/${saveId}/days/${yyyy}/${mm}/${date}.json`;
}

export class FileSystemDAL implements ISaveDAL {

  // ── Save meta ─────────────────────────────────────────────────────────────

  async listSaves(): Promise<SaveMeta[]> {
    await mkdir(SAVES_DIR, { recursive: true });
    const glob = new Bun.Glob("*.json");
    const saves: SaveMeta[] = [];
    for await (const path of glob.scan(SAVES_DIR)) {
      const file = Bun.file(`${SAVES_DIR}/${path}`);
      saves.push((await file.json()) as SaveMeta);
    }
    saves.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    return saves;
  }

  async readMeta(saveId: string): Promise<SaveMeta | null> {
    const file = Bun.file(metaPath(saveId));
    if (!(await file.exists())) return null;
    return file.json() as Promise<SaveMeta>;
  }

  async writeMeta(meta: SaveMeta): Promise<void> {
    await mkdir(SAVES_DIR, { recursive: true });
    await Bun.write(metaPath(meta.id), JSON.stringify(meta, null, 2));
  }

  async deleteSave(saveId: string): Promise<void> {
    const p = metaPath(saveId);
    const f = Bun.file(p);
    if (await f.exists()) await unlink(p);
    const dir = `${SAVES_DIR}/${saveId}`;
    try { await rm(dir, { recursive: true, force: true }); } catch { /* ok */ }
  }

  // ── Season ────────────────────────────────────────────────────────────────

  async readSeason(saveId: string): Promise<SeasonData | null> {
    const file = Bun.file(seasonPath(saveId));
    if (!(await file.exists())) return null;
    return file.json() as Promise<SeasonData>;
  }

  async writeSeason(saveId: string, season: SeasonData): Promise<void> {
    await mkdir(`${SAVES_DIR}/${saveId}`, { recursive: true });
    await Bun.write(seasonPath(saveId), JSON.stringify(season, null, 2));
  }

  async readSeasonArchive(saveId: string, year: number): Promise<SeasonArchive | null> {
    const file = Bun.file(seasonArchivePath(saveId, year));
    if (!(await file.exists())) return null;
    return file.json() as Promise<SeasonArchive>;
  }

  async writeSeasonArchive(saveId: string, archive: SeasonArchive): Promise<void> {
    const dir = `${SAVES_DIR}/${saveId}/seasons/${archive.year}`;
    await mkdir(dir, { recursive: true });
    await Bun.write(seasonArchivePath(saveId, archive.year), JSON.stringify(archive, null, 2));
  }

  // ── Transfers ─────────────────────────────────────────────────────────────

  async readTransfers(saveId: string): Promise<TransferRecord[]> {
    const file = Bun.file(transfersPath(saveId));
    if (!(await file.exists())) return [];
    return file.json() as Promise<TransferRecord[]>;
  }

  async writeTransfers(saveId: string, transfers: TransferRecord[]): Promise<void> {
    await mkdir(`${SAVES_DIR}/${saveId}`, { recursive: true });
    await Bun.write(transfersPath(saveId), JSON.stringify(transfers, null, 2));
  }

  async readTransfersArchive(saveId: string, year: number): Promise<TransferRecord[] | null> {
    const file = Bun.file(transfersArchivePath(saveId, year));
    if (!(await file.exists())) return null;
    return file.json() as Promise<TransferRecord[]>;
  }

  async writeTransfersArchive(saveId: string, year: number, transfers: TransferRecord[]): Promise<void> {
    const dir = `${SAVES_DIR}/${saveId}/seasons/${year}`;
    await mkdir(dir, { recursive: true });
    await Bun.write(transfersArchivePath(saveId, year), JSON.stringify(transfers, null, 2));
  }

  // ── Squads ────────────────────────────────────────────────────────────────

  async readSquad(saveId: string, leagueSlug: string, clubSlug: string): Promise<Squad | null> {
    const file = Bun.file(squadPath(saveId, leagueSlug, clubSlug));
    if (!(await file.exists())) return null;
    return file.json() as Promise<Squad>;
  }

  async writeSquad(saveId: string, leagueSlug: string, clubSlug: string, squad: Squad): Promise<void> {
    const dir = `${SAVES_DIR}/${saveId}/squads/${leagueSlug}`;
    await mkdir(dir, { recursive: true });
    await Bun.write(squadPath(saveId, leagueSlug, clubSlug), JSON.stringify(squad, null, 2));
  }

  async squadExists(saveId: string, leagueSlug: string, clubSlug: string): Promise<boolean> {
    return Bun.file(squadPath(saveId, leagueSlug, clubSlug)).exists();
  }

  async listLeagues(saveId: string): Promise<string[]> {
    const dir = `${SAVES_DIR}/${saveId}/squads`;
    try {
      const entries = await readdir(dir, { withFileTypes: true });
      return entries.filter((e) => e.isDirectory()).map((e) => e.name);
    } catch {
      return [];
    }
  }

  async listSquadsInLeague(saveId: string, leagueSlug: string): Promise<Squad[]> {
    const dir = `${SAVES_DIR}/${saveId}/squads/${leagueSlug}`;
    const glob = new Bun.Glob("*.json");
    const squads: Squad[] = [];
    for await (const path of glob.scan(dir)) {
      squads.push((await Bun.file(`${dir}/${path}`).json()) as Squad);
    }
    return squads;
  }

  async listAllSquads(saveId: string): Promise<Squad[]> {
    const dir = `${SAVES_DIR}/${saveId}/squads`;
    const glob = new Bun.Glob("**/*.json");
    const squads: Squad[] = [];
    for await (const path of glob.scan(dir)) {
      const raw = (await Bun.file(`${dir}/${path}`).json()) as Squad;
      const segs = path.replace(/\.json$/i, "").split("/");
      const leagueFromPath = segs.length >= 2 ? segs[0]! : undefined;
      squads.push(
        leagueFromPath ? { ...raw, leagueSlug: leagueFromPath } : raw,
      );
    }
    return squads;
  }

  // ── Tactics ───────────────────────────────────────────────────────────────

  async readTactics(saveId: string): Promise<TacticsSave | null> {
    const file = Bun.file(tacticsPath(saveId));
    if (!(await file.exists())) return null;
    return file.json() as Promise<TacticsSave>;
  }

  async writeTactics(saveId: string, tactics: TacticsSave): Promise<void> {
    await mkdir(`${SAVES_DIR}/${saveId}`, { recursive: true });
    await Bun.write(tacticsPath(saveId), JSON.stringify(tactics, null, 2));
  }

  async readMarket(saveId: string): Promise<MarketState | null> {
    const file = Bun.file(marketPath(saveId));
    if (!(await file.exists())) return null;
    return file.json() as Promise<MarketState>;
  }

  async writeMarket(saveId: string, market: MarketState): Promise<void> {
    await mkdir(`${SAVES_DIR}/${saveId}`, { recursive: true });
    await Bun.write(marketPath(saveId), JSON.stringify(market, null, 2));
  }

  // ── Day logs ──────────────────────────────────────────────────────────────

  async readDayLog(saveId: string, date: string): Promise<StoredDayLog | null> {
    const file = Bun.file(dayLogPath(saveId, date));
    if (!(await file.exists())) return null;
    return file.json() as Promise<StoredDayLog>;
  }

  async writeDayLog(saveId: string, date: string, log: StoredDayLog): Promise<void> {
    const [yyyy, mm] = date.split("-");
    await mkdir(`${SAVES_DIR}/${saveId}/days/${yyyy}/${mm}`, { recursive: true });
    await Bun.write(dayLogPath(saveId, date), JSON.stringify(log, null, 2));
  }
}
