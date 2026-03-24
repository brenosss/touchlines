/**
 * Centralized 0–10 rating colors (overall avg, stat values, badges).
 * Use everywhere a numeric player score is shown so scout, squad, dashboard, and player page match.
 */

function clamp10(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(10, Math.max(0, value));
}

/**
 * Pill/badge: background + text + border (e.g. avg in tables).
 */
export function ratingBadgeClasses10(value: number): string {
  const v = clamp10(value);
  if (v >= 8) return "bg-primary/20 text-primary border-primary/50";
  if (v >= 7) return "bg-blue-500/20 text-blue-400 border-blue-500/50";
  if (v >= 6) return "bg-muted text-foreground border-border";
  if (v >= 5) return "bg-chart-4/20 text-chart-4 border-chart-4/50";
  return "bg-destructive/20 text-destructive border-destructive/50";
}

/**
 * Text-only colour for bare numbers (formation lineup, match preview ratings, table cells).
 */
export function ratingTextClass10(value: number): string {
  const v = clamp10(value);
  if (v >= 8) return "text-primary";
  if (v >= 7) return "text-blue-400";
  if (v >= 6) return "text-foreground";
  if (v >= 5) return "text-chart-4";
  return "text-destructive";
}

/**
 * Horizontal stat bar fill inside attribute rows (PlayerCard).
 */
export function ratingBarFillClass10(value: number): string {
  const v = clamp10(value);
  if (v >= 8) return "bg-primary";
  if (v >= 7) return "bg-blue-400";
  if (v >= 6) return "bg-chart-4";
  if (v >= 5) return "bg-muted-foreground/60";
  return "bg-destructive";
}

/**
 * SVG stroke for the circular avg ring (PlayerCard).
 */
export function ratingRingStrokeHex10(value: number): string {
  const v = clamp10(value);
  if (v >= 8) return "#a3e635";
  if (v >= 7) return "#60a5fa";
  if (v >= 6) return "#e5e7eb";
  if (v >= 5) return "#fbbf24";
  return "#f87171";
}

/**
 * Match preview / UI that uses 10–100 style display rating (e.g. `Math.round(avg * 10)`).
 * Maps back to the same tiers as 0–10.
 */
export function ratingTextClassDisplay100(r: number): string {
  return ratingTextClass10(r / 10);
}
