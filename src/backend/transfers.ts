import { randomUUID } from "crypto";
import { saveService } from "@/backend/SaveService";
import { executeTransferFee, getPlayerClubBalance } from "@/backend/FinancialService";
import type { TransferRecord } from "@/types/transferTypes";
import type { TransferRef } from "@/types/dayLogTypes";
import {
  evaluateTransferOffer,
  squadsAfterAcceptedTransfer,
} from "@/Domain/transfer/transferAcceptance";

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

      // ── Resolve squads ────────────────────────────────────────────────────
      const buyerResolved = { leagueSlug: meta.leagueSlug, clubSlug: meta.clubSlug };
      const sellerResolved = await saveService.resolveSquadId(saveId, fromSquadId);
      if (!sellerResolved) return Response.json({ error: "selling squad not found" }, { status: 404 });

      const [sellerSquad, buyerSquad] = await Promise.all([
        saveService.getSquad(saveId, sellerResolved.leagueSlug, sellerResolved.clubSlug),
        saveService.getSquad(saveId, buyerResolved.leagueSlug, buyerResolved.clubSlug),
      ]);
      if (!sellerSquad) return Response.json({ error: "selling squad not found" }, { status: 404 });
      if (!buyerSquad) return Response.json({ error: "buying squad not found" }, { status: 404 });

      // ── Budget check (player's club balance) ──────────────────────────────
      const playerBalance = getPlayerClubBalance(meta);
      if (playerBalance < fee) {
        return Response.json({ error: "Insufficient funds" }, { status: 400 });
      }
      // Also check the transfer budget allocation
      const transferBudget = buyerSquad.finances?.transferBudget ?? 0;
      if (transferBudget < fee) {
        return Response.json({ error: "Exceeds transfer budget" }, { status: 400 });
      }

      const player = sellerSquad.players.find((p) => p.id === playerId);
      if (!player) return Response.json({ error: "player not found" }, { status: 404 });

      // ── AI acceptance decision ────────────────────────────────────────────
      const { accepted, reason } = evaluateTransferOffer(player, sellerSquad, fee);

      const transferId = randomUUID();
      const date = meta.currentDate ?? new Date().toISOString().slice(0, 10);

      const record: TransferRecord = {
        id: transferId,
        date,
        playerId,
        playerName: player.name,
        playerPosition: player.positions[0] ?? "—",
        playerAge: player.age,
        fromSquadId,
        fromSquadName: sellerSquad.name,
        toSquadId: buyerSquad.id,
        toSquadName: buyerSquad.name,
        fee,
        direction: "in",
        status: accepted ? "accepted" : "rejected",
        reason,
      };

      let updatedMeta = meta;

      if (accepted) {
        // Move player between squads (no money here — FinancialService handles that)
        const { selling, buying } = squadsAfterAcceptedTransfer(
          player,
          sellerSquad,
          buyerSquad,
          buyerSquad.id,
          playerId,
        );

        // Exchange money via FinancialService
        const isSellerPlayerClub = sellerResolved.clubSlug === meta.clubSlug;
        updatedMeta = await executeTransferFee(
          saveId,
          meta,
          { squad: buying, ...buyerResolved, isPlayerClub: true },
          { squad: selling, ...sellerResolved, isPlayerClub: isSellerPlayerClub },
          fee,
        );

        await Promise.all([
          saveService.saveSquad(saveId, sellerResolved.leagueSlug, sellerResolved.clubSlug, selling),
          saveService.saveSquad(saveId, buyerResolved.leagueSlug, buyerResolved.clubSlug, buying),
        ]);
      }

      await saveService.appendTransfer(saveId, record);
      const ref: TransferRef = { kind: "transfer_ref", transferId };
      await saveService.appendDayEvent(saveId, date, ref);

      return Response.json({ record, newClubMoney: updatedMeta.clubMoney });
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },
};
