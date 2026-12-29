import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { researchGames } = await loadModule('../../src/lib/nbaResearch.ts');
const { upcomingOpponent, researchSeasonYear, seasonLabel, sidebarViewportHeight } = await loadModule('../../src/lib/nbaFilters.ts');
const { parseNbaHistory } = await loadModule('../../src/lib/nbaFeed.ts');
const { fetchNbaHistory } = await loadModule('../../src/api/nba.ts');
const { NbaFilters } = await loadModule('../../src/components/sports/NbaFilters.tsx');
const { NbaMinutesFilterPanel } = await loadModule('../../src/components/sports/NbaMinutesFilter.tsx');
const { NbaStatChart } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const base = NBA_DEMO_PROFILES[0].games[0];
const games = Array.from({ length: 90 }, (_, index) => ({ ...base, game: index + 1, opponentId: index % 3 === 0 ? '2' : '3', minutes: 20 + index % 20 }));
const home = { id: '1', code: 'AAA', name: 'Home team', logo: null }, away = { id: '2', code: 'BBB', name: 'Away team', logo: null };
const selection = { player: { id: '100', teamId: '1', name: 'Test Player', shortName: 'T. Player', role: 'G', jersey: '1', status: '' }, matchup: { id: '111', home, away, date: '2026-12-30', startsAt: '2026-12-31T00:00Z', season: 2027, seasonType: 2, state: 'pre', status: 'Scheduled' } };
const props = { lineInput: '24.5', window: 20, season: 'current', currentSeason: 2027, h2h: false, opponent: away, matchingGames: 20, minutesRange: [0, 40], maximumMinutes: 40, location: 'all', side: 'over', onLineChange() {}, onWindowChange() {}, onSeasonChange() {}, onH2hChange() {}, onMinutesChange() {}, onLocationChange() {}, onSideChange() {}, onReset() {}, onClose() {} };
function elements(element) { return React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : []; }

test('Last 20 selects the newest 20 observations while Max returns every available observation without mutation', () => {
  const before = JSON.stringify(games);
  assert.deepEqual(researchGames(games, 20).map(game => game.game), games.slice(-20).map(game => game.game));
  assert.equal(researchGames(games, 'max').length, 90);
  assert.equal(researchGames(games, 'max', [30, 39]).length, 40);
  assert.deepEqual(researchGames(games, 0), []);
  assert.equal(JSON.stringify(games), before);
});

test('H2H uses the upcoming opponent ID before taking the last N games and still applies minute/location filters', () => {
  const all = games.filter(game => game.opponentId === '2');
  assert.deepEqual(researchGames(games, 20, [0, Infinity], 'all', '2').map(game => game.game), all.slice(-20).map(game => game.game));
  assert.equal(researchGames(games, 'max', [0, Infinity], 'all', '2').length, 30);
  assert.deepEqual(researchGames(games, 'max', [30, 35], 'away', '2').map(game => game.game), all.filter(game => game.minutes >= 30 && game.minutes <= 35).map(game => game.game));
  assert.deepEqual(researchGames(games, 'max', [0, Infinity], 'all', 'missing'), []);
  assert.equal(upcomingOpponent(selection), away);
  assert.equal(upcomingOpponent({ ...selection, player: { ...selection.player, teamId: '2' } }), home);
  assert.equal(upcomingOpponent({ ...selection, player: { ...selection.player, teamId: 'other' } }), null);
  assert.equal(upcomingOpponent(null), null);
});

test('season controls identify actual NBA year pairs and request a distinct previous-season cache URL', async context => {
  assert.equal(seasonLabel(2027), '2026–27');
  assert.equal(researchSeasonYear(2027, 'previous'), 2026);
  const calls = [];
  context.mock.method(globalThis, 'fetch', async url => { calls.push(url); return new Response(JSON.stringify({ names: ['points'], filters: [{ name: 'season', value: '2026' }], events: {}, seasonTypes: [] })); });
  assert.deepEqual(await fetchNbaHistory(selection, new AbortController().signal, false, 2026), []);
  assert.match(calls[0], /season=2026&/);
  assert.equal(selection.matchup.season, 2027);
  assert.throws(() => parseNbaHistory({ names: ['points'], filters: [{ name: 'season', value: '2027' }], events: {}, seasonTypes: [] }, selection, 2026), /different season/);
});

test('Max history includes reported playoff rows, retains season/opponent IDs, and excludes preseason', () => {
  const row = id => ({ eventId: id, stats: ['30', '20', '5', '4', '2-6'] });
  const event = { gameDate: '2026-04-01T00:00Z', atVs: 'vs', homeTeamScore: '110', awayTeamScore: '100', opponent: away };
  const payload = { names: ['minutes', 'points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted'], filters: [{ name: 'season', value: '2026' }], events: { '1': event, '2': { ...event, gameDate: '2026-05-01T00:00Z' }, '3': event }, seasonTypes: [{ displayName: '2025-26 Regular Season', categories: [{ events: [row('1')] }] }, { displayName: '2025-26 Postseason', categories: [{ events: [row('2')] }] }, { displayName: '2025-26 Preseason', categories: [{ events: [row('3')] }] }] };
  const history = parseNbaHistory(payload, selection, 2026);
  assert.equal(history.length, 2);
  assert.ok(history.every(game => game.season === 2026 && game.opponentId === '2'));
  assert.equal(researchGames(history, 'max', [0, Infinity], 'all', '2').length, 2);
});

test('lookback, season and H2H controls expose their effective state and propagate changes', () => {
  const calls = [];
  const controls = elements(NbaFilters({ ...props, onWindowChange: value => calls.push(value), onSeasonChange: value => calls.push(value), onH2hChange: value => calls.push(value) }));
  const buttons = controls.filter(node => node.type === 'button');
  assert.equal(buttons.find(button => button.props.children === 'Last 20').props['aria-pressed'], true);
  buttons.find(button => button.props.children === 'Max').props.onClick();
  const season = controls.find(node => node.props['aria-label'] === 'Season');
  React.Children.toArray(season.props.children)[1].props.onClick();
  buttons.find(button => button.props.title === 'Head to head against Away team').props.onClick();
  assert.deepEqual(calls, ['max', 'previous', true]);
  const html = render(NbaFilters, { ...props, window: 'max', h2h: true, matchingGames: 3 });
  assert.match(html, /3 matching games · Max vs BBB/);
  assert.match(html, /2026–27/);
  assert.match(html, /2025–26/);
  const noOpponent = elements(NbaFilters({ ...props, opponent: null })).find(node => node.type === 'button' && node.props.title === 'Choose a player from a scheduled game');
  assert.equal(noOpponent.props.disabled, true);
});

test('Minutes starts as an inert collapsed disclosure and reveals two half-minute range handles', () => {
  let toggles = 0;
  const panelProps = { id: 'minutes-test', value: [10.5, 35.5], maximum: 40, onChange() {}, open: false, onToggle: () => toggles++ };
  const panel = NbaMinutesFilterPanel(panelProps);
  const trigger = elements(panel).find(node => node.type === 'button');
  assert.equal(trigger.props['aria-expanded'], false);
  trigger.props.onClick();
  assert.equal(toggles, 1);
  const hidden = render(NbaMinutesFilterPanel, panelProps);
  assert.match(hidden, /aria-hidden="true" inert=""/);
  assert.match(hidden, /10.5–35.5 min/);
  const open = render(NbaMinutesFilterPanel, { ...panelProps, open: true });
  assert.match(open, /aria-expanded="true"/);
  assert.match(open, /aria-hidden="false"/);
  assert.equal((open.match(/type="range"/g) ?? []).length, 2);
  assert.equal((open.match(/step="0.5"/g) ?? []).length, 2);
});

test('Max charts retain every bar and expand their coordinate width instead of overlapping season labels', () => {
  const html = render(NbaStatChart, { games, metric: 'points', line: 24.5, variant: 'workspace' });
  assert.equal((html.match(/data-nba-game=/g) ?? []).length, 90);
  const width = Number(html.match(/viewBox="0 0 (\d+) 240"/)[1]);
  assert.ok(width > 830);
});

test('the rail height ends above the visible window bottom and expands when the page reaches its sticky position', () => {
  assert.equal(sidebarViewportHeight(800, 180), 602);
  assert.equal(sidebarViewportHeight(800, 18), 764);
  assert.equal(sidebarViewportHeight(600, 120), 462);
  assert.equal(sidebarViewportHeight(800, -50), 764);
  assert.ok(sidebarViewportHeight(400, 190) >= 200);
});
