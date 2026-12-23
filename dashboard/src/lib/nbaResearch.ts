import type { MinutesRange, NbaGame, NbaMetric, ResearchSide } from '../types/sports';
import { playerRestContext, type NbaContextSelection } from './nbaContext';
import { MAX_GAME_COUNT } from './nbaFilters';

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

export function researchGames(games: NbaGame[], window: number | 'max', minutes: MinutesRange = [0, Infinity], location = 'all', opponentId: string | null = null, context: NbaContextSelection = {}) {
  const opponents = opponentId ? games.filter(game => game.opponentId === opponentId) : games;
  const limit = window === 'max' ? MAX_GAME_COUNT : Number.isInteger(window) && window > 0 ? Math.min(window, MAX_GAME_COUNT) : 0;
  const recent = limit ? opponents.slice(-limit) : [];
  const b2b = context.b2bOnly ? playerRestContext(games).b2bGames : null;
  const range = context.fgaRange;
  const validRange = !range || (Number.isInteger(range[0]) && Number.isInteger(range[1]) && range[0] >= 0 && range[1] >= range[0]);
  return recent.filter(game => Number.isFinite(game.minutes) && game.minutes >= minutes[0] && game.minutes <= minutes[1] && (location === 'all' || game.location === location) && (!b2b || b2b.has(game.game)) && validRange && (!range || (typeof game.fieldGoalAttempts === 'number' && Number.isFinite(game.fieldGoalAttempts) && game.fieldGoalAttempts >= range[0] && game.fieldGoalAttempts <= range[1])));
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
