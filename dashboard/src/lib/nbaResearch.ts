import type { MinutesRange, NbaGame, NbaMetric, ResearchSide } from '../types/sports';

export function comparisonOutcome(value: number, line: number | null, side: ResearchSide = 'over') {
  const result = compareResearchLine(value, line);
  if (result === 'neutral' || result === 'push') return result;
  return (result === 'above') === (side === 'over') ? 'match' : 'miss';
}

export function compareResearchLine(value: number, line: number | null) {
  if (line === null) return 'neutral';
  return value > line ? 'above' : value < line ? 'below' : 'push';
}

export const RESEARCH_RESULT_LABELS = {
  above: 'Over', below: 'Under', push: 'On the line', neutral: 'Enter a line',
} as const;

export function parseResearchLine(value: string): number | null {
  if (!value.trim()) return null;
  const number = Number(value);
  return Number.isInteger(number * 2) && number >= 0 && number <= 200 ? number : null;
}

export function researchGames(games: NbaGame[], window: number | 'max', minutes: MinutesRange = [0, Infinity], location = 'all', opponentId: string | null = null) {
  const opponents = opponentId ? games.filter(game => game.opponentId === opponentId) : games;
  const recent = window === 'max' ? opponents : Number.isInteger(window) && window > 0 ? opponents.slice(-window) : [];
  return recent.filter(game => Number.isFinite(game.minutes) && game.minutes >= minutes[0] && game.minutes <= minutes[1] && (location === 'all' || game.location === location));
}

export function researchSummary(games: NbaGame[], metric: NbaMetric, line: number | null) {
  const values = games.map(game => game[metric]);
  const count = values.length;
  return {
    count, average: count ? values.reduce((sum, value) => sum + value, 0) / count : null,
    averageMinutes: count ? games.reduce((sum, game) => sum + game.minutes, 0) / count : null,
    above: line === null ? null : values.filter(value => value > line).length,
    below: line === null ? null : values.filter(value => value < line).length,
    on: line === null ? null : values.filter(value => value === line).length,
  };
}
