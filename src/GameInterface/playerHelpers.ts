import type { RosterPlayer, PlayerStatsRecord } from "@/types/playerTypes";

export type StatusLevel = 1 | 2 | 3 | 4 | 5;

export interface DisplayPlayer {
  id: string;
  squadId?: string;
  /** Primary position (first in list), used for sorting. */
  pos: string;
  /** All positions the player can play, in preference order. */
  positions: string[];
  name: string;
  age: number;
  avg: number;
  energy: number;
  salary: string;
  value: string;
  goals: number;
  avgRating: number;
  phase: StatusLevel;
  training: StatusLevel;
  moral: StatusLevel;
  status: "fit" | "injured" | "suspended";
  club: string;
  stats: PlayerStatsRecord;
  archetype: string;
  traits: string[];
  summary: string;
  preferredFoot: "left" | "right";
}

function computeAvg(stats: PlayerStatsRecord): number {
  const values = Object.values(stats);
  if (values.length === 0) return 5.0;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function estimateValue(avg: number, age: number): string {
  const base = avg * avg * 0.8;
  const ageFactor = age <= 24 ? 1.3 : age <= 28 ? 1.0 : age <= 32 ? 0.7 : 0.4;
  const value = base * ageFactor;
  if (value >= 100) return `${Math.round(value)}M`;
  if (value >= 10) return `${value.toFixed(1)}M`;
  return `${value.toFixed(1)}M`;
}

function estimateSalary(avg: number): string {
  const weekly = Math.round(avg * avg * 350);
  if (weekly >= 1000) return `${(weekly / 1000).toFixed(0)}k`;
  return `${weekly}`;
}

function fitnessToStatus(fitness: number): StatusLevel {
  if (fitness >= 85) return 5;
  if (fitness >= 70) return 4;
  if (fitness >= 50) return 3;
  if (fitness >= 30) return 2;
  return 1;
}

function moraleToStatus(morale: number): StatusLevel {
  if (morale >= 85) return 5;
  if (morale >= 70) return 4;
  if (morale >= 50) return 3;
  if (morale >= 30) return 2;
  return 1;
}

function trainingToStatus(sessions: number): StatusLevel {
  if (sessions >= 20) return 5;
  if (sessions >= 10) return 4;
  if (sessions >= 5) return 3;
  if (sessions >= 1) return 2;
  return 1;
}

export function toDisplayPlayer(
  player: RosterPlayer,
  clubName: string,
): DisplayPlayer {
  const avg = computeAvg(player.stats);
  const log = player.seasonLog;
  return {
    id: player.id,
    squadId: player.squadId,
    pos: player.positions[0] ?? "—",
    positions: player.positions.length > 0 ? player.positions : ["—"],
    name: player.name,
    age: player.age,
    avg: Math.round(avg * 10) / 10,
    energy: log ? Math.round(log.fitness) : 100,
    salary: estimateSalary(avg),
    value: estimateValue(avg, player.age),
    goals: log?.goals ?? 0,
    avgRating: log ? Math.round((log.avgRating ?? 0) * 10) / 10 : 0,
    phase: log ? fitnessToStatus(log.fitness) : (3 as StatusLevel),
    training: log ? trainingToStatus(log.trainingSessions) : (3 as StatusLevel),
    moral: log ? moraleToStatus(log.morale) : (3 as StatusLevel),
    status: "fit",
    club: clubName,
    stats: player.stats,
    archetype: player.profile.archetype,
    traits: player.profile.traits,
    summary: player.profile.summary,
    preferredFoot: player.preferredFoot,
  };
}
