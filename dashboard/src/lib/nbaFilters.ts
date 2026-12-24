import type { NbaGame, NbaSelection, ResearchSeason, ResearchWindow } from '../types/sports';

export function seasonLabel(year: number) { return `${year - 1}–${String(year).slice(-2)}`; }
export function researchSeasonYear(current: number, choice: ResearchSeason) { return current - (choice === 'previous' ? 1 : 0); }
export function researchSeasonScope(current: number, choice: ResearchSeason) { return choice === 'all' ? 'all' as const : researchSeasonYear(current, choice); }
export function researchSeasonLabel(current: number, choice: ResearchSeason) { return choice === 'all' ? 'All seasons' : seasonLabel(researchSeasonYear(current, choice)); }
export function lookbackLabel(window: ResearchWindow) { return window === 'max' ? 'Max' : `Last ${window}`; }
export const MAX_GAME_COUNT = 5000;
export function parseGameCount(value: string) {
  if (!/^\d+$/.test(value.trim())) return null;
  const count = Number(value);
  return Number.isSafeInteger(count) && count >= 1 && count <= MAX_GAME_COUNT ? count : null;
}
export function mergeSeasonGames(seasons: NbaGame[][]) {
  const seen = new Set<string>();
  return seasons.flat().sort((a, b) => (a.season ?? 0) - (b.season ?? 0) || a.game - b.game).filter(game => {
    const key = game.eventId ?? `${game.season}:${game.game}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map((game, index) => ({ ...game, game: index + 1 }));
}
export function upcomingOpponent(selection: NbaSelection | null) {
  if (!selection) return null;
  if (selection.player.teamId === selection.matchup.home.id) return selection.matchup.away;
  if (selection.player.teamId === selection.matchup.away.id) return selection.matchup.home;
  return null;
}
