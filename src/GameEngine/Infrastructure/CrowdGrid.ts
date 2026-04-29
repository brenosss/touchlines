/**
 * Crowd grid — Layer 1 of the spatial infrastructure.
 *
 * Discrete, low-resolution density grid over the pitch. Every player contributes:
 *   • +2 to their own cell
 *   • +1 to each of the 8 Chebyshev-1 neighbours
 *
 * Storage is team-agnostic (`teamA` / `teamB`). Consumers that care about
 * "attack vs defense" derive that from the ball holder via `attackingTeam(state)`.
 *
 * Pure module — no Pixi, React, or DOM imports. Safe to call from anywhere.
 */

import { PITCH_LENGTH, PITCH_WIDTH } from '@/GameEngine/Domain/pitch';
import type { GameState, TeamId } from '@/GameEngine/types';

export const GRID_COLS = 24;
export const GRID_ROWS = 16;

export const SCORE_SELF = 2;
export const SCORE_NEAR = 0.5;

export const CELL_W = PITCH_LENGTH / GRID_COLS; // 5.25 yd
export const CELL_H = PITCH_WIDTH / GRID_ROWS;  // 4.5 yd

/** 2D matrix indexed as `grid[row][col]`. */
export type GridMatrix = number[][];

export interface CrowdGrid {
  /** Team A density. */
  teamA: GridMatrix;
  /** Team B density. */
  teamB: GridMatrix;
  /** Combined density: `teamA + teamB` cell-by-cell. */
  crowd: GridMatrix;
}

export function createMatrix(): GridMatrix {
  const m: GridMatrix = new Array(GRID_ROWS);
  for (let r = 0; r < GRID_ROWS; r++) m[r] = new Array<number>(GRID_COLS).fill(0);
  return m;
}

export function getCellIndex(x: number, y: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.floor(x / CELL_W)));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor(y / CELL_H)));
  return { col, row };
}

export function applyInfluence(grid: GridMatrix, col: number, row: number): void {
  grid[row]![col]! += SCORE_SELF;
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) continue;
      grid[r]![c]! += SCORE_NEAR;
    }
  }
}

export function computeCrowdGrid(state: GameState): CrowdGrid {
  const teamA = createMatrix();
  const teamB = createMatrix();
  for (const p of state.players) {
    const { col, row } = getCellIndex(p.x, p.y);
    if (p.team === 'A') applyInfluence(teamA, col, row);
    else applyInfluence(teamB, col, row);
  }
  const crowd = createMatrix();
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      crowd[r]![c] = teamA[r]![c]! + teamB[r]![c]!;
    }
  }
  return { teamA, teamB, crowd };
}

export function maxValue(grid: GridMatrix): number {
  let max = 0;
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const v = grid[r]![c]!;
      if (v > max) max = v;
    }
  }
  return max;
}

/**
 * Team currently holding the ball, or `null` if the holder cannot be resolved.
 * Consumers use this to label `teamA` / `teamB` matrices as attack / defense.
 */
export function attackingTeam(state: GameState): TeamId | null {
  return state.players.find(p => p.id === state.ballHolderId)?.team ?? null;
}
