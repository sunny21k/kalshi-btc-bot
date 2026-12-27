import type { NbaGame, NbaMetric } from '../types/sports';
import { NBA_TEAMS } from '../content/nbaTeams';

export function gameOpponent(game: NbaGame) {
  const local = game.opponent ? NBA_TEAMS[game.opponent] : null;
  return local ? { ...local, code: game.opponent! } : game.opponentName ? { name: game.opponentName, code: game.opponentCode || 'OPP', logo: game.opponentLogo ?? null } : null;
}

export function gameDate(value: string | null | undefined, compact = false) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Date not recorded';
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return 'Date not recorded';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(compact ? {} : { year: 'numeric' as const }), timeZone: 'UTC' }).format(date);
}

export function gameScore(game: NbaGame) {
  const score = game.score;
  if (!score || ![score.team, score.opponent].every(value => Number.isInteger(value) && value >= 0) || score.team === score.opponent) return null;
  const margin = score.team - score.opponent;
  return { label: margin > 0 ? 'Won' : 'Lost', short: margin > 0 ? 'W' : 'L', margin: Math.abs(margin), score: `${score.team}–${score.opponent}` };
}

export function sportsbookClosingLines(game: NbaGame, metric: NbaMetric) {
  return (game.closingLines?.[metric] ?? []).filter(quote => quote.book.trim() && Number.isFinite(quote.line) && quote.line >= 0 && ['recorded', 'example'].includes(quote.source));
}

export function americanOdds(value: number | null | undefined) {
  return typeof value === 'number' && Number.isInteger(value) && Math.abs(value) >= 100 ? `${value > 0 ? '+' : ''}${value}` : '—';
}

type Bounds = { left: number; right: number; top: number; bottom: number };
export type TooltipPoint = { x: number; y: number };
export function gameTooltipPosition(anchor: Bounds, size: { width: number; height: number }, viewport: { width: number; height: number }, pointer?: TooltipPoint | null) {
  const inset = 8, gap = 10;
  const width = Math.min(size.width, Math.max(0, viewport.width - inset * 2));
  const height = Math.min(size.height, Math.max(0, viewport.height - inset * 2));
  if (pointer && Number.isFinite(pointer.x) && Number.isFinite(pointer.y)) {
    const offset = 16;
    const left = pointer.x + offset + width <= viewport.width - inset ? pointer.x + offset : pointer.x - width - offset;
    const top = pointer.y + offset + height <= viewport.height - inset ? pointer.y + offset : pointer.y - height - offset;
    return { left: Math.max(inset, Math.min(left, viewport.width - width - inset)), top: Math.max(inset, Math.min(top, viewport.height - height - inset)) };
  }
  const left = Math.max(inset, Math.min((anchor.left + anchor.right - width) / 2, viewport.width - width - inset));
  const above = anchor.top - height - gap;
  const top = above >= inset ? above : Math.max(inset, Math.min(anchor.bottom + gap, viewport.height - height - inset));
  return { left, top };
}
