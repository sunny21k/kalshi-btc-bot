import type { NbaGame } from '../types/sports';

function appearanceDay(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const day = Date.parse(`${value}T12:00:00Z`);
  return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value ? day : null;
}

// Consecutive player appearances; this does not infer a team's schedule.
export function playerRestContext(games: NbaGame[]) {
  const days = [...new Set(games.map(game => appearanceDay(game.playedOn)).filter((day): day is number => day !== null))].sort((a, b) => a - b);
  const consecutive = new Set(days.filter((day, index) => index > 0 && day - days[index - 1] === 86_400_000));
  return { available: days.length > 1, b2bGames: new Set(games.filter(game => consecutive.has(appearanceDay(game.playedOn) ?? -1)).map(game => game.game)) };
}

export function maximumFga(games: NbaGame[]) {
  return games.reduce((maximum, game) => Number.isInteger(game.fieldGoalAttempts) && game.fieldGoalAttempts! >= 0 ? Math.max(maximum, game.fieldGoalAttempts!) : maximum, 0);
}

export type NbaContextSelection = { b2bOnly?: boolean; fgaRange?: [number, number] | null };
