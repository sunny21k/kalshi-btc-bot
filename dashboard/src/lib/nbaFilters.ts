import type { NbaSelection, ResearchSeason, ResearchWindow } from '../types/sports';

export function seasonLabel(year: number) { return `${year - 1}–${String(year).slice(-2)}`; }
export function researchSeasonYear(current: number, choice: ResearchSeason) { return current - (choice === 'previous' ? 1 : 0); }
export function lookbackLabel(window: ResearchWindow) { return window === 'max' ? 'Max' : `Last ${window}`; }
export function upcomingOpponent(selection: NbaSelection | null) {
  if (!selection) return null;
  if (selection.player.teamId === selection.matchup.home.id) return selection.matchup.away;
  if (selection.player.teamId === selection.matchup.away.id) return selection.matchup.home;
  return null;
}
export function sidebarViewportHeight(viewportHeight: number, top: number) {
  return Math.max(200, Math.floor(viewportHeight - Math.max(18, top) - 18));
}
