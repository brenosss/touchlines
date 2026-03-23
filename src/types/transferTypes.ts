export interface TransferRecord {
  id: string;
  date: string;             // "YYYY-MM-DD"
  playerId: string;
  playerName: string;
  playerPosition: string;  // positions[0]
  playerAge: number;
  fromSquadId: string;
  fromSquadName: string;
  toSquadId: string;
  toSquadName: string;
  fee: number;              // raw £ (e.g. 12_500_000 = £12.5M)
  direction: "in" | "out"; // from the user-managed club's perspective
  status: "accepted" | "rejected";
  reason: string;
}
