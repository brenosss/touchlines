import { randomUUID } from "crypto";
import { saveService } from "@/backend/SaveService";
import type { TransferRecord } from "@/types/transferTypes";
import type { TransferRef } from "@/types/dayLogTypes";
import {
  evaluateTransferOffer,
  squadsAfterAcceptedTransfer,
} from "@/GameEngine/Domain/Transfers";

export const transferRoutes = {
  "/api/saves/:saveId/transfers": async (
    req: Request & { params: Record<string, string> },
  ) => {
    const saveId = req.params.saveId!;

    if (req.method === "GET") {
      const meta = await saveService.getMeta(saveId);
      if (!meta) return Response.json({ error: "save not found" }, { status: 404 });
      return Response.json(await saveService.getTransfers(saveId));
    }

    if (req.method === "POST") {
      const meta = await saveService.getMeta(saveId);
      if (!meta) return Response.json({ error: "save not found" }, { status: 404 });

      let body: unknown;
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "invalid body" }, { status: 400 });
      }

      if (!body || typeof body !== "object") {
        return Response.json({ error: "missing or invalid fields" }, { status: 400 });
      }

      const { playerId, fromSquadId, fee } = body as Record<string, unknown>;
      if (typeof playerId !== "string" || playerId.length === 0) {
        return Response.json({ error: "missing or invalid fields" }, { status: 400 });
      }
      if (typeof fromSquadId !== "string" || fromSquadId.length === 0) {
        return Response.json({ error: "missing or invalid fields" }, { status: 400 });
      }
      if (typeof fee !== "number" || !Number.isFinite(fee) || fee <= 0) {
        return Response.json({ error: "missing or invalid fields" }, { status: 400 });
      }

      const toResolved = { leagueSlug: meta.leagueSlug, clubSlug: meta.clubSlug };
      const fromResolved = await saveService.resolveSquadId(saveId, fromSquadId);

      if (!fromResolved) return Response.json({ error: "selling squad not found" }, { status: 404 });

      const [fromSquad, toSquad] = await Promise.all([
        saveService.getSquad(saveId, fromResolved.leagueSlug, fromResolved.clubSlug),
        saveService.getSquad(saveId, toResolved.leagueSlug, toResolved.clubSlug),
      ]);

      if (!fromSquad) return Response.json({ error: "selling squad not found" }, { status: 404 });
      if (!toSquad) return Response.json({ error: "buying squad not found" }, { status: 404 });
      if (toSquad.money < fee) {
        return Response.json({ error: "Insufficient funds" }, { status: 400 });
      }

      const player = fromSquad.players.find((p) => p.id === playerId);
      if (!player) return Response.json({ error: "player not found" }, { status: 404 });

      const buyerInternalId = toSquad.id;

      const { accepted, reason } = evaluateTransferOffer(player, fromSquad, fee);

      const transferId = randomUUID();
      const date = meta.currentDate ?? new Date().toISOString().slice(0, 10);
      const direction: "in" | "out" = fromSquadId === buyerInternalId ? "out" : "in";

      const record: TransferRecord = {
        id: transferId,
        date,
        playerId,
        playerName: player.name,
        playerPosition: player.positions[0] ?? "—",
        playerAge: player.age,
        fromSquadId,
        fromSquadName: fromSquad.name,
        toSquadId: buyerInternalId,
        toSquadName: toSquad.name,
        fee,
        direction,
        status: accepted ? "accepted" : "rejected",
        reason,
      };

      let newClubMoney = toSquad.money;

      if (accepted) {
        const { selling, buying } = squadsAfterAcceptedTransfer(
          player,
          fromSquad,
          toSquad,
          fee,
          buyerInternalId,
          playerId,
        );
        newClubMoney = buying.money;

        await Promise.all([
          saveService.saveSquad(saveId, fromResolved.leagueSlug, fromResolved.clubSlug, selling),
          saveService.saveSquad(saveId, toResolved.leagueSlug, toResolved.clubSlug, buying),
        ]);
      }

      await saveService.appendTransfer(saveId, record);

      const ref: TransferRef = { kind: "transfer_ref", transferId };
      await saveService.appendDayEvent(saveId, date, ref);

      await saveService.updateMeta(saveId, { clubMoney: newClubMoney });

      return Response.json({ record, newClubMoney });
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },
};
