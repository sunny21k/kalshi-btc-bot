import { parseNbaHistory, parseNbaRoster, parseNbaSlate, validNbaDate } from '../lib/nbaFeed';
import type { NbaSelection } from '../types/sports';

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
export async function fetchNbaHistory(selection: NbaSelection, signal: AbortSignal, fresh = false, season = selection.matchup.season) {
  if (!/^\d+$/.test(selection.player.id)) throw Error('Invalid player.');
  if (!Number.isInteger(season) || season < 1947 || season > selection.matchup.season) throw Error('Invalid NBA season.');
  return parseNbaHistory(await read(`${HISTORY}/${selection.player.id}/gamelog?season=${season}&seasontype=${selection.matchup.seasonType}`, signal, fresh), selection, season);
}
