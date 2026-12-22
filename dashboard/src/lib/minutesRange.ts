import type { MinutesRange, NbaGame } from '../types/sports';
import { moveNumberRangeHandle, normalizeNumberRange, rangeLimit } from './numberRange';

export function minutesLimit(value: number) {
  return rangeLimit(value, .5);
}

export function maximumMinutes(games: NbaGame[]) {
  return minutesLimit(games.reduce((maximum, game) => Number.isFinite(game.minutes) && game.minutes >= 0 ? Math.max(maximum, game.minutes) : maximum, 0));
}

export function normalizeMinutesRange(range: MinutesRange, maximum: number): MinutesRange {
  return normalizeNumberRange(range, maximum, .5);
}

export function moveMinutesHandle(range: MinutesRange, handle: 'lower' | 'upper', value: number, maximum: number): MinutesRange {
  return moveNumberRangeHandle(range, handle, value, maximum, .5);
}

export function formatMinutes(value: number) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value);
}
