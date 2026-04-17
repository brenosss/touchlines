import { saveService } from "@/backend/SaveService";
import type { SaveMeta } from "@/backend/SaveService";
import { applyBroadcasting } from "@/backend/FinancialService";
import { DEFAULT_TACTICS } from "@/types/tacticsTypes";
import type { TacticsSave } from "@/types/tacticsTypes";
import type { TrainingIntensity } from "@/types/developmentTypes";

// Re-export SaveMeta as SaveFile so existing imports keep working
export type SaveFile = SaveMeta;
export type { SaveMeta };
export type { SeasonData } from "@/types/calendarTypes";

export const saveRoutes = {
  "/api/saves": async (req: Request) => {
    if (req.method === "GET") {
      const saves = await saveService.listSaves();
      return Response.json(saves);
    }

    if (req.method === "POST") {
      let body: Record<string, unknown>;
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "invalid body" }, { status: 400 });
      }
      try {
        const meta = await saveService.createSave(body as Parameters<typeof saveService.createSave>[0]);
        // Credit season broadcasting revenue to initial balance
        const finalMeta = await applyBroadcasting(meta.id, meta, meta.leagueSlug, meta.clubId);
        return Response.json(finalMeta, { status: 201 });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "failed to create save";
        return Response.json({ error: msg }, { status: 500 });
      }
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },

  "/api/saves/:id": async (req: Request & { params: Record<string, string> }) => {
    const id = req.params.id!;

    if (req.method === "GET") {
      const meta = await saveService.getMeta(id);
      if (!meta) return Response.json({ error: "save not found" }, { status: 404 });

      // Try legacy season.json first (old saves)
      let season = await saveService.getSeason(id);

      // New multi-league format: build season from per-round files
      if (!season && meta.activeLeagues?.length) {
        const playerLeagueState = meta.activeLeagues.find(
          (l) => l.leagueSlug === meta.leagueSlug,
        );
        if (playerLeagueState) {
          const calendar = await saveService.getAllFixturesForLeague(id, meta.leagueSlug);
          season = {
            year: playerLeagueState.year,
            start: playerLeagueState.start,
            end: playerLeagueState.end,
            calendar,
            restDays: playerLeagueState.restDays ?? [],
          };
        }
      }

      return Response.json({ ...meta, season: season ?? undefined });
    }

    if (req.method === "PUT") {
      const existing = await saveService.getMeta(id);
      if (!existing) return Response.json({ error: "save not found" }, { status: 404 });

      let body: Record<string, unknown>;
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "invalid body" }, { status: 400 });
      }

      // Build an explicit patch to prevent overwriting protected fields
      const patch: Partial<Omit<SaveMeta, "id" | "createdAt">> = {};
      if (body.formation      !== undefined) patch.formation      = body.formation      as string;
      if (body.pressing_style !== undefined) patch.pressing_style = body.pressing_style as SaveMeta["pressing_style"];
      if (body.defensive_line !== undefined) patch.defensive_line = body.defensive_line as SaveMeta["defensive_line"];
      if (body.width          !== undefined) patch.width          = body.width          as SaveMeta["width"];
      if (body.build_up       !== undefined) patch.build_up       = body.build_up       as SaveMeta["build_up"];
      if (body.offside_trap   !== undefined) patch.offside_trap   = body.offside_trap   as boolean;
      if (body.currentDate    !== undefined) patch.currentDate    = body.currentDate    as string;
      if (body.clubMoney      !== undefined) patch.clubMoney      = body.clubMoney      as number;
      if (body.min_energy_to_train !== undefined) {
        const n = Number(body.min_energy_to_train);
        if (!Number.isFinite(n)) return Response.json({ error: "invalid min_energy_to_train" }, { status: 400 });
        patch.min_energy_to_train = Math.min(100, Math.max(0, Math.round(n)));
      }
      if (body.training_intensity !== undefined) {
        const ti = body.training_intensity as string;
        if (ti !== "light" && ti !== "normal" && ti !== "heavy")
          return Response.json({ error: "invalid training_intensity" }, { status: 400 });
        patch.training_intensity = ti as TrainingIntensity;
      }

      // Apply defaults for tactical fields that weren't set yet on the existing meta
      if (!patch.formation      && !existing.formation)      patch.formation      = "4-3-3";
      if (!patch.pressing_style && !existing.pressing_style) patch.pressing_style = DEFAULT_TACTICS.pressing_style;
      if (!patch.defensive_line && !existing.defensive_line) patch.defensive_line = DEFAULT_TACTICS.defensive_line;
      if (!patch.width          && !existing.width)          patch.width          = DEFAULT_TACTICS.width;
      if (!patch.build_up       && !existing.build_up)       patch.build_up       = DEFAULT_TACTICS.build_up;
      if (patch.offside_trap === undefined && existing.offside_trap === undefined)
        patch.offside_trap = DEFAULT_TACTICS.offside_trap;

      const updated = await saveService.updateMeta(id, patch);
      return Response.json(updated);
    }

    if (req.method === "DELETE") {
      const existing = await saveService.getMeta(id);
      if (!existing) return Response.json({ error: "save not found" }, { status: 404 });
      await saveService.deleteSave(id);
      return Response.json({ ok: true });
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },

  "/api/saves/:id/tactics": async (req: Request & { params: Record<string, string> }) => {
    const id = req.params.id!;

    if (req.method === "GET") {
      const meta = await saveService.getMeta(id);
      if (!meta) return Response.json({ error: "save not found" }, { status: 404 });
      const tactics = await saveService.getTactics(id);
      return Response.json(tactics);
    }

    if (req.method === "PUT") {
      const meta = await saveService.getMeta(id);
      if (!meta) return Response.json({ error: "save not found" }, { status: 404 });

      let body: Partial<TacticsSave>;
      try { body = await req.json(); } catch {
        return Response.json({ error: "invalid body" }, { status: 400 });
      }

      const existing = (await saveService.getTactics(id)) ?? {
        formation:      meta.formation      ?? "4-3-3",
        pressing_style: meta.pressing_style ?? DEFAULT_TACTICS.pressing_style,
        defensive_line: meta.defensive_line ?? DEFAULT_TACTICS.defensive_line,
        width:          meta.width          ?? DEFAULT_TACTICS.width,
        build_up:       meta.build_up       ?? DEFAULT_TACTICS.build_up,
        offside_trap:   meta.offside_trap   ?? DEFAULT_TACTICS.offside_trap,
        lineup:         [],
      } satisfies TacticsSave;

      const updated: TacticsSave = {
        formation:      body.formation      ?? existing.formation,
        pressing_style: body.pressing_style ?? existing.pressing_style,
        defensive_line: body.defensive_line ?? existing.defensive_line,
        width:          body.width          ?? existing.width,
        build_up:       body.build_up       ?? existing.build_up,
        offside_trap:   body.offside_trap   !== undefined ? body.offside_trap : existing.offside_trap,
        lineup:         body.lineup         ?? existing.lineup,
      };

      await saveService.saveTactics(id, updated);
      await saveService.updateMeta(id, {
        formation:      updated.formation,
        pressing_style: updated.pressing_style,
        defensive_line: updated.defensive_line,
        width:          updated.width,
        build_up:       updated.build_up,
        offside_trap:   updated.offside_trap,
      });
      return Response.json(updated);
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },
};
