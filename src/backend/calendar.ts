/**
 * Calendar — round-robin fixture generation.
 *
 * Generates a full double round-robin schedule (home + away leg) for a
 * league competition using the "circle method" (Berger tables).
 *
 * All dates are distributed evenly between season_start and season_end.
 */

export type { Fixture, SeasonData } from '@/types/calendarTypes';
import type { Fixture } from '@/types/calendarTypes';

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Circle-method rotation: fix index 0, rotate the rest.
 * The last element of the tail moves to the front of the tail.
 */
function circleRotate(arr: string[]): string[] {
  if (arr.length <= 2) return arr;
  const tail = arr.slice(1);
  return [arr[0]!, tail[tail.length - 1]!, ...tail.slice(0, -1)];
}

/**
 * Parse "2025-26" → { start: "2025-08-15", end: "2026-05-20", year: 2025 }
 */
export function parseSeasonDates(season: string): { start: string; end: string; year: number } {
  const year = parseInt(season.split('-')[0]!, 10);
  return {
    year,
    start: `${year}-08-15`,
    end:   `${year + 1}-05-20`,
  };
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Generate a full double round-robin calendar.
 *
 * @param competition  Competition slug stored on each fixture.
 * @param teamIds      Squad IDs of all participating teams.
 * @param seasonStart  ISO date string for round 1.
 * @param seasonEnd    ISO date string for final round.
 */
export function generateCalendar(
  competition: string,
  teamIds:     string[],
  seasonStart: string,
  seasonEnd:   string,
): Fixture[] {
  const teams = [...teamIds];

  // Circle method requires an even number of teams; add a bye if odd
  if (teams.length % 2 !== 0) teams.push('__bye__');

  const n              = teams.length;
  const roundsPerLeg   = n - 1;
  const matchesPerRound = n / 2;
  const totalRounds    = roundsPerLeg * 2;

  const startMs    = new Date(seasonStart).getTime();
  const endMs      = new Date(seasonEnd).getTime();
  const intervalMs = totalRounds > 1 ? (endMs - startMs) / (totalRounds - 1) : 0;

  function roundDate(roundNumber: number): string {
    const ms = startMs + intervalMs * (roundNumber - 1);
    return new Date(ms).toISOString().slice(0, 10);
  }

  // ── Build first-leg pairings ───────────────────────────────────────────────
  const firstLegPairings: [string, string][][] = [];
  let current = [...teams];

  for (let r = 0; r < roundsPerLeg; r++) {
    const round: [string, string][] = [];
    for (let i = 0; i < matchesPerRound; i++) {
      const a = current[i]!;
      const b = current[n - 1 - i]!;
      if (a !== '__bye__' && b !== '__bye__') {
        round.push([a, b]);
      }
    }
    firstLegPairings.push(round);
    current = circleRotate(current);
  }

  // ── Build fixture list ─────────────────────────────────────────────────────
  const fixtures: Fixture[] = [];
  let seq = 0;

  const makeId = () => `fix_${(++seq).toString().padStart(4, '0')}`;

  // First leg
  for (let r = 0; r < roundsPerLeg; r++) {
    const roundNumber = r + 1;
    const date = roundDate(roundNumber);
    for (const [home, away] of firstLegPairings[r]!) {
      fixtures.push({ id: makeId(), date, competition, round: roundNumber, home, away, played: false, result: null });
    }
  }

  // Second leg — same pairings, home/away reversed
  for (let r = 0; r < roundsPerLeg; r++) {
    const roundNumber = roundsPerLeg + r + 1;
    const date = roundDate(roundNumber);
    for (const [away, home] of firstLegPairings[r]!) {
      fixtures.push({ id: makeId(), date, competition, round: roundNumber, home, away, played: false, result: null });
    }
  }

  return fixtures;
}
