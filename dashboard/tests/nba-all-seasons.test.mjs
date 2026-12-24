import assert from 'node:assert/strict';
import test from 'node:test';
import { loadModule } from './helpers/load-module.mjs';

const { fetchNbaHistoryScope } = await loadModule('../../src/api/nba.ts');
const { availableNbaSeasons } = await loadModule('../../src/lib/nbaFeed.ts');
const selection = { player: { id: '9001' }, matchup: { season: 2027, seasonType: 2, startsAt: '2026-12-31T00:00Z' } };
function payload(year, years = [year]) {
  const eventId = String(year * 10);
  return {
    filters: [{ name: 'season', value: String(year), options: years.map(value => ({ value: String(value) })) }],
    names: ['minutes', 'points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade'],
    events: { [eventId]: { gameDate: `${year - 1}-11-10T00:00Z`, atVs: 'vs' } },
    seasonTypes: [{ displayName: `${year - 1}-${String(year).slice(-2)} Regular Season`, categories: [{ events: [{ eventId, stats: ['30', '20', '5', '4', '2'] }] }] }],
  };
}

test('All seasons loads the advertised career with at most three simultaneous requests and unique game IDs', async context => {
  const years = [2027, 2026, 2025, 2024, 2023], requests = [], progress = [];
  let active = 0, maximumActive = 0;
  context.mock.method(globalThis, 'fetch', async url => {
    const year = Number(new URL(url).searchParams.get('season'));
    requests.push(year); active++; maximumActive = Math.max(maximumActive, active);
    await new Promise(resolve => setTimeout(resolve, 3));
    active--;
    return new Response(JSON.stringify(payload(year, years)));
  });
  const result = await fetchNbaHistoryScope(selection, new AbortController().signal, true, 'all', value => progress.push(value));
  assert.deepEqual(requests.sort(), [...years].sort());
  assert.ok(maximumActive <= 3);
  assert.equal(result.loadedSeasons, 5);
  assert.equal(result.warning, '');
  assert.deepEqual(result.games.map(game => game.season), [2023, 2024, 2025, 2026, 2027]);
  assert.deepEqual(result.games.map(game => game.game), [1, 2, 3, 4, 5]);
  assert.deepEqual(progress.at(-1), { loaded: 5, total: 5 });
});

test('partial career data is labeled and missing season discovery is never presented as complete All data', async context => {
  context.mock.method(globalThis, 'fetch', async url => {
    const year = Number(new URL(url).searchParams.get('season'));
    return year === 2026 ? new Response('{}', { status: 503 }) : new Response(JSON.stringify(payload(year, [2027, 2026])));
  });
  const result = await fetchNbaHistoryScope(selection, new AbortController().signal, true, 'all');
  assert.equal(result.loadedSeasons, 1);
  assert.match(result.warning, /Loaded 1 of 2 seasons/);
  assert.match(result.warning, /2025–26/);
  context.mock.restoreAll();
  context.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ ...payload(2027), filters: [{ name: 'season', value: '2027' }] })));
  await assert.rejects(fetchNbaHistoryScope(selection, new AbortController().signal, true, 'all'), /All-season history is unavailable/);
  const aborted = new AbortController(); aborted.abort();
  await assert.rejects(fetchNbaHistoryScope(selection, aborted.signal, false, 'all'), { name: 'AbortError' });
});

test('season discovery ignores duplicates, future years and malformed years', () => {
  assert.deepEqual(availableNbaSeasons({ filters: [{ name: 'season', options: [{ value: '2027' }, { value: '2026' }, { value: '2026' }, { value: '2030' }, { value: 'bad' }, { value: '1940' }] }] }, 2027), [2027, 2026]);
});
