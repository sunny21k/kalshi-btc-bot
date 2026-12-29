import type { MinutesRange, NbaGame } from '../types/sports';

export function minutesLimit(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.ceil(value * 2) / 2) : 0;
}

export function maximumMinutes(games: NbaGame[]) {
  return minutesLimit(games.reduce((maximum, game) => Number.isFinite(game.minutes) && game.minutes >= 0 ? Math.max(maximum, game.minutes) : maximum, 0));
}

export function normalizeMinutesRange(range: MinutesRange, maximum: number): MinutesRange {
  const cap = minutesLimit(maximum);
  const upper = Math.min(cap, Math.max(0, Number.isFinite(range[1]) ? Math.round(range[1] * 2) / 2 : cap));
  const lower = Math.min(upper, Math.max(0, Number.isFinite(range[0]) ? Math.round(range[0] * 2) / 2 : 0));
  return [lower, upper];
}

export function moveMinutesHandle(range: MinutesRange, handle: 'lower' | 'upper', value: number, maximum: number): MinutesRange {
  const [lower, upper] = normalizeMinutesRange(range, maximum);
  const cap = minutesLimit(maximum);
  const next = Math.min(cap, Math.max(0, Math.round(value * 2) / 2));
  if (!Number.isFinite(next)) return [lower, upper];
  return handle === 'lower' ? [Math.min(next, upper), upper] : [lower, Math.max(next, lower)];
}

export function formatMinutes(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
}
