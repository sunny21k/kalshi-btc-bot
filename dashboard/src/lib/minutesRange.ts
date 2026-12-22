import type { MinutesRange, NbaGame } from '../types/sports';

export function maximumMinutes(games: NbaGame[]) {
  return games.reduce((maximum, game) => Number.isFinite(game.minutes) && game.minutes >= 0 ? Math.max(maximum, game.minutes) : maximum, 0);
}

export function normalizeMinutesRange(range: MinutesRange, maximum: number): MinutesRange {
  const cap = Number.isFinite(maximum) ? Math.max(0, maximum) : 0;
  const upper = Math.min(cap, Math.max(0, Number.isFinite(range[1]) ? range[1] : cap));
  const lower = Math.min(upper, Math.max(0, Number.isFinite(range[0]) ? range[0] : 0));
  return [lower, upper];
}

export function moveMinutesHandle(range: MinutesRange, handle: 'lower' | 'upper', value: number, maximum: number): MinutesRange {
  const [lower, upper] = normalizeMinutesRange(range, maximum);
  const cap = Number.isFinite(maximum) ? Math.max(0, maximum) : 0;
  const next = Math.min(cap, Math.max(0, Math.round(value * 10) / 10));
  if (!Number.isFinite(next)) return [lower, upper];
  return handle === 'lower' ? [Math.min(next, upper), upper] : [lower, Math.max(next, lower)];
}

export function formatMinutes(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value);
}
