import { randomUUID } from "crypto";
import { saveService } from "@/backend/SaveService";
import type { Squad, RosterPlayer } from "@/types/playerTypes";
import type { TransferRecord } from "@/types/transferTypes";
import type { TransferRef } from "@/types/dayLogTypes";
import { computeWeightedScore } from "@/GameInterface/playerHelpers";

// ── AI decision ───────────────────────────────────────────────────────────────

function playerOverallRating(player: RosterPlayer): number {
  return computeWeightedScore(player.stats, player.positions[0] ?? "CM");
}

function teamAvgRating(squad: Squad): number {
  if (squad.players.length === 0) return 5;
  const sum = squad.players.reduce((s, p) => s + playerOverallRating(p), 0);
  return sum / squad.players.length;
}

/** Mirror of playerHelpers.estimateValue but returns raw £ number. */
function computeExpectedValue(avg: number, age: number): number {
  const base      = avg * avg * 0.8;
  const ageFactor = age <= 24 ? 1.3 : age <= 28 ? 1.0 : age <= 32 ? 0.7 : 0.4;
  return Math.round(base * ageFactor) * 1_000_000;
}

function evaluateOffer(
  player:    RosterPlayer,
  fromSquad: Squad,
  fee:       number,
): { accepted: boolean; reason: string } {
  if (fromSquad.players.length <= 14) {
    return { accepted: false, reason: "Squad depth is insufficient" };
  }

  const posCount = fromSquad.players.filter((p) =>
    p.positions.some((pos) => player.positions.includes(pos)),
  ).length;
  if (posCount <= 1) {
    return { accepted: false, reason: "Squad depth is insufficient" };
  }

  const pRating        = playerOverallRating(player);
  const teamAvg        = teamAvgRating(fromSquad);
  const relativeStrength = pRating - teamAvg;

  const expectedValue  = computeExpectedValue(pRating, player.age);
  const offerScore     = fee / expectedValue;

  const financialPressure =
    fromSquad.money < 10_000_000  ? 1.0 :
    fromSquad.money < 50_000_000  ? 0.5 :
    0.1;

  const decisionScore = offerScore * 0.6 + financialPressure * 0.3 - relativeStrength * 0.5;

  if (decisionScore > 0.8) {
    return {
      accepted: true,
      reason: offerScore >= 1.2 ? "Offer was very strong" : "Club accepted due to financial situation",
    };
  }

  if (relativeStrength > 0.5) return { accepted: false, reason: "Player is important to the team" };
  if (offerScore < 0.8)        return { accepted: false, reason: "Offer is too low" };
  return { accepted: false, reason: "Club rejected the offer" };
}

// ── Routes ────────────────────────────────────────────────────────────────────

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

      let body: { playerId: string; fromSquadId: string; fee: number };
      try {
        body = await req.json();
      } catch {
        return Response.json({ error: "invalid body" }, { status: 400 });
      }

      const { playerId, fromSquadId, fee } = body;
      if (!playerId || !fromSquadId || typeof fee !== "number" || fee <= 0) {
        return Response.json({ error: "missing or invalid fields" }, { status: 400 });
      }

      const mySquadId  = `${meta.leagueSlug}_${meta.clubSlug}`;

      const [fromResolved, toResolved] = await Promise.all([
        saveService.resolveSquadId(saveId, fromSquadId),
        saveService.resolveSquadId(saveId, mySquadId),
      ]);

      if (!fromResolved) return Response.json({ error: "selling squad not found" }, { status: 404 });
      if (!toResolved)   return Response.json({ error: "buying squad not found" },  { status: 404 });

      const [fromSquad, toSquad] = await Promise.all([
        saveService.getSquad(saveId, fromResolved.leagueSlug, fromResolved.clubSlug),
        saveService.getSquad(saveId, toResolved.leagueSlug,   toResolved.clubSlug),
      ]);

      if (!fromSquad) return Response.json({ error: "selling squad not found" }, { status: 404 });
      if (!toSquad)   return Response.json({ error: "buying squad not found" },  { status: 404 });
      if (toSquad.money < fee) return Response.json({ error: "Insufficient funds" }, { status: 400 });

      const player = fromSquad.players.find((p) => p.id === playerId);
      if (!player) return Response.json({ error: "player not found" }, { status: 404 });

      const { accepted, reason } = evaluateOffer(player, fromSquad, fee);

      const transferId  = randomUUID();
      const date        = meta.currentDate ?? new Date().toISOString().slice(0, 10);
      const direction: "in" | "out" = fromSquadId === mySquadId ? "out" : "in";

      const record: TransferRecord = {
        id:             transferId,
        date,
        playerId,
        playerName:     player.name,
        playerPosition: player.positions[0] ?? "—",
        playerAge:      player.age,
        fromSquadId,
        fromSquadName:  fromSquad.name,
        toSquadId:      mySquadId,
        toSquadName:    toSquad.name,
        fee,
        direction,
        status:  accepted ? "accepted" : "rejected",
        reason,
      };

      // ── If accepted: mutate save-local squads ────────────────────────────
      let newClubMoney = toSquad.money;

      if (accepted) {
        const updatedPlayer: RosterPlayer = { ...player, squadId: mySquadId };
        const updatedFrom: Squad = {
          ...fromSquad,
          players: fromSquad.players.filter((p) => p.id !== playerId),
          money:   fromSquad.money + fee,
        };
        const updatedTo: Squad = {
          ...toSquad,
          players: [...toSquad.players, updatedPlayer],
          money:   toSquad.money - fee,
        };
        newClubMoney = updatedTo.money;

        await Promise.all([
          saveService.saveSquad(saveId, fromResolved.leagueSlug, fromResolved.clubSlug, updatedFrom),
          saveService.saveSquad(saveId, toResolved.leagueSlug,   toResolved.clubSlug,   updatedTo),
        ]);
      }

      // Persist TransferRecord in transfers.json
      await saveService.appendTransfer(saveId, record);

      // Append a compact TransferRef to today's day log
      const ref: TransferRef = { kind: "transfer_ref", transferId };
      await saveService.appendDayEvent(saveId, date, ref);

      // Update clubMoney on the save meta
      await saveService.updateMeta(saveId, { clubMoney: newClubMoney });

      return Response.json({ record, newClubMoney });
    }

    return Response.json({ error: "method not allowed" }, { status: 405 });
  },
};
