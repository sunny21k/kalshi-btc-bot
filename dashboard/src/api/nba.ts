import { availableNbaSeasons, parseNbaHistory, parseNbaRoster, parseNbaSlate, validNbaDate } from '../lib/nbaFeed';
import { mergeSeasonGames, seasonLabel } from '../lib/nbaFilters';
import type { NbaGame, NbaSelection, ResearchSeasonScope } from '../types/sports';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const HISTORY = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes';
const cache = new Map<string, { expires: number; data: unknown }>();
async function read(url: string, signal: AbortSignal, fresh = false) {
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const saved = cache.get(url);
  if (!fresh && saved && saved.expires > Date.now()) return saved.data;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, 10000);
  try {
    const response = await fetch(url, { signal: controller.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
    if (!response.ok) throw Error(`NBA data is unavailable (${response.status}). Try again.`);
    const data: unknown = await response.json();
    cache.set(url, { expires: Date.now() + 5 * 60000, data });
    if (cache.size > 150) cache.delete(cache.keys().next().value!);
    return data;
  } catch (error) {
    if (signal.aborted) throw error;
    if (error instanceof SyntaxError) throw Error('NBA data was not valid JSON. Try again.');
    if (error instanceof TypeError) throw Error('Could not reach the NBA data feed. Try again.');
    throw Error(error instanceof Error && error.name !== 'AbortError' ? error.message : 'NBA data timed out. Try again.');
  } finally { clearTimeout(timer); signal.removeEventListener('abort', abort); }
}
export async function fetchNbaSlate(date: string, signal: AbortSignal, fresh = false) {
  if (!validNbaDate(date)) throw Error('Choose a valid date.');
  return parseNbaSlate(await read(`${SITE}/scoreboard?dates=${date.replace(/-/g, '')}&limit=100`, signal, fresh), date);
}
export async function fetchNbaRoster(team: string, season: number, signal: AbortSignal, fresh = false) {
  if (!/^\d+$/.test(team) || !Number.isInteger(season)) throw Error('Invalid team or season.');
  return parseNbaRoster(await read(`${SITE}/teams/${team}/roster?season=${season}`, signal, fresh), team, season);
}
function historyUrl(selection: NbaSelection, season: number) {
  if (!/^\d+$/.test(selection.player.id)) throw Error('Invalid player.');
  if (!Number.isInteger(season) || season < 1947 || season > selection.matchup.season) throw Error('Invalid NBA season.');
  return `${HISTORY}/${selection.player.id}/gamelog?season=${season}&seasontype=${selection.matchup.seasonType}`;
}
export async function fetchNbaHistory(selection: NbaSelection, signal: AbortSignal, fresh = false, season = selection.matchup.season) {
  return parseNbaHistory(await read(historyUrl(selection, season), signal, fresh), selection, season);
}

export type HistoryProgress = { loaded: number; total: number };
export async function fetchNbaHistoryScope(selection: NbaSelection, signal: AbortSignal, fresh = false, scope: ResearchSeasonScope = selection.matchup.season, onProgress?: (progress: HistoryProgress) => void) {
  if (scope !== 'all') return { games: await fetchNbaHistory(selection, signal, fresh, scope), warning: '', loadedSeasons: 1 };
  const current = selection.matchup.season;
  const payload = await read(historyUrl(selection, current), signal, fresh);
  const first = parseNbaHistory(payload, selection, current);
  const years = availableNbaSeasons(payload, current);
  if (!years.length) throw Error('All-season history is unavailable. Choose a season or try again.');
  const remaining = years.filter(year => year !== current);
  const histories: NbaGame[][] = years.includes(current) ? [first] : [];
  const failed: number[] = [];
  let cursor = 0, finished = histories.length;
  onProgress?.({ loaded: finished, total: years.length });
  await Promise.all(Array.from({ length: Math.min(3, remaining.length) }, async () => {
    while (cursor < remaining.length) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const year = remaining[cursor++];
      try { histories.push(await fetchNbaHistory(selection, signal, fresh, year)); }
      catch (error) { if (signal.aborted) throw error; failed.push(year); }
      finished++;
      onProgress?.({ loaded: finished, total: years.length });
    }
  }));
  if (!histories.length) throw Error('No season history could be loaded. Try again.');
  return { games: mergeSeasonGames(histories), loadedSeasons: histories.length, warning: failed.length ? `Loaded ${histories.length} of ${years.length} seasons. Unavailable: ${failed.sort((a, b) => b - a).map(seasonLabel).join(', ')}. Retry to check these seasons.` : '' };
}
