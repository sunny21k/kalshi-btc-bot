import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const feed = await loadModule('../../src/lib/nbaFeed.ts');
const api = await loadModule('../../src/api/nba.ts');
const { NbaGameGroup } = await loadModule('../../src/components/sports/NbaGameGroup.tsx');
const { NbaResearchPage } = await loadModule('../../src/components/sports/NbaResearchPage.tsx');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const home = { id: '8', abbreviation: 'DET', displayName: 'Detroit Pistons', logo: 'https://a.espncdn.com/i/teamlogos/nba/500/det.png' };
const away = { id: '3', abbreviation: 'NO', displayName: 'New Orleans Pelicans' };
const event = { id: '111', date: '2026-12-31T00:00Z', season: { year: 2027, type: 2 }, status: { type: { state: 'pre', description: 'Scheduled' } }, competitions: [{ competitors: [{ homeAway: 'home', team: home }, { homeAway: 'away', team: away }] }] };
const matchup = feed.parseNbaSlate({ events: [event] }, '2026-12-30')[0];
const athlete = { id: '100', displayName: 'Test Player', shortName: 'T. Player', jersey: '1', position: { abbreviation: 'G' }, status: { type: 'active' }, injuries: [{ status: 'Out' }] };
const rosterPayload = { team: { id: '8' }, season: { year: 2027 }, athletes: [athlete] };
const player = feed.parseNbaRoster(rosterPayload, '8', 2027)[0];
const selection = { player, matchup };

test('NBA dates use New York days, including UTC rollover, DST and leap days', () => {
  assert.equal(feed.nbaDate(new Date('2026-12-31T00:30Z')), '2026-12-30');
  assert.equal(feed.nbaDate(new Date('2026-07-01T03:30Z')), '2026-06-30');
  assert.equal(feed.shiftNbaDate('2028-02-28', 1), '2028-02-29');
  assert.equal(feed.shiftNbaDate('2026-12-31', 1), '2027-01-01');
  assert.equal(feed.validNbaDate('2026-02-30'), false);
  assert.throws(() => feed.shiftNbaDate('not-a-date', 1));
  assert.equal(feed.nbaTipoff(matchup), '7:00 PM ET');
});

test('schedule parsing orders games, removes duplicate events, and rejects wrong-date or malformed responses', () => {
  const later = { ...event, id: '112', date: '2026-12-31T02:00Z' };
  const games = feed.parseNbaSlate({ events: [later, event, event] }, '2026-12-30');
  assert.deepEqual(games.map(game => game.id), ['111', '112']);
  assert.equal(games[0].away.code, 'NO');
  assert.equal(games[0].home.code, 'DET');
  assert.deepEqual(feed.parseNbaSlate({ events: [] }, '2026-12-30'), []);
  assert.throws(() => feed.parseNbaSlate({ events: [event] }, '2026-12-29'), /usable schedule/);
  assert.throws(() => feed.parseNbaSlate({}, '2026-12-30'), /incomplete/);
  assert.equal(feed.nbaLogo('javascript:alert(1)'), null);
  assert.equal(feed.nbaLogo('https://untrusted.example/logo.png'), null);
});

test('rosters retain reported injury status and include every supplied player without a display cap', () => {
  const athletes = Array.from({ length: 24 }, (_, index) => ({ ...athlete, id: String(100 + index), displayName: `Player ${index}` }));
  const players = feed.parseNbaRoster({ ...rosterPayload, athletes: [...athletes, athletes[0]] }, '8', 2027);
  assert.equal(players.length, 24);
  assert.equal(players[0].status, 'Out');
  assert.throws(() => feed.parseNbaRoster(rosterPayload, '3', 2027), /not available/);
  assert.throws(() => feed.parseNbaRoster(rosterPayload, '8', 2026), /not available/);
  const html = render(NbaGameGroup, { game: matchup, rosters: { '2027:8': { players, state: 'ready' }, '2027:3': { players: [], state: 'ready' } }, open: true, query: '', selected: '', onSelect() {}, onToggle() {}, onRetry() {} });
  assert.equal((html.match(/class="nba-roster-player"/g) ?? []).length, 24);
  assert.match(html, /DET roster/);
  assert.match(html, /NO roster/);
  assert.match(html, /Out/);
  assert.doesNotMatch(html, /All positions|Position filter/);
});

test('game group selection carries both the correct athlete and game and search never drops unresolved rosters', () => {
  const calls = [];
  const props = { game: matchup, rosters: { '2027:8': { players: [player], state: 'ready' } }, open: true, query: '', selected: '', onSelect: value => calls.push(value), onToggle() {}, onRetry() {} };
  function elements(element) { return React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : []; }
  const button = elements(NbaGameGroup(props)).find(element => element.props.className === 'nba-roster-player');
  button.props.onClick();
  assert.deepEqual(calls, [selection]);
  assert.match(render(NbaGameGroup, { ...props, query: 'missing' }), /Loading New Orleans Pelicans players/);
  assert.equal(render(NbaGameGroup, { ...props, query: 'missing', rosters: { ...props.rosters, '2027:3': { players: [], state: 'ready' } } }), '');
});

test('real player profiles start with no invented line or example stats', () => {
  const profile = feed.rosterProfile(selection);
  assert.deepEqual(profile.lines, { points: null, rebounds: null, assists: null, threes: null });
  assert.deepEqual(profile.games, []);
  assert.equal(profile.dataSource, 'recorded');
  assert.equal(profile.team.code, 'DET');
});

test('rosters preserve supplied ESPN headshots through player selection without guessing missing URLs', () => {
  const headshot = 'https://a.espncdn.com/i/headshots/nba/players/full/100.png';
  const players = feed.parseNbaRoster({ ...rosterPayload, athletes: [{ ...athlete, headshot: { href: headshot } }] }, '8', 2027);
  assert.equal(players[0].headshot, headshot);
  assert.equal(feed.rosterProfile({ player: players[0], matchup }).headshot, headshot);
  assert.equal(player.headshot, null);
  assert.equal(feed.rosterProfile(selection).headshot, null);
  const invalid = feed.parseNbaRoster({ ...rosterPayload, athletes: [{ ...athlete, headshot: { href: 'https://untrusted.example/100.png' } }] }, '8', 2027);
  assert.equal(invalid[0].headshot, null);
});

test('headshot sources accept only HTTPS ESPN NBA player images', () => {
  const image = 'https://a.espncdn.com/i/headshots/nba/players/full/100.png';
  assert.equal(feed.nbaHeadshot(image), image);
  for (const source of [undefined, null, '', {}, 'javascript:alert(1)', image.replace('https:', 'http:'), image.replace('a.espncdn.com', 'a.espncdn.com.example'), image.replace('https://', 'https://user@'), image.replace('/headshots/nba/players/full/100.png', '/teamlogos/nba/500/det.png')]) {
    assert.equal(feed.nbaHeadshot(source), null);
  }
});

test('player logs map stat columns, exclude DNP and preseason rows, and use only games before selected tipoff', () => {
  const names = ['minutes', 'points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade-threePointFieldGoalsAttempted', 'fieldGoalsMade-fieldGoalsAttempted'];
  const stats = ['31:30', '28', '7', '0', '4-9', '10-19'];
  const details = { gameDate: '2026-12-29T00:00Z', atVs: 'at', homeTeamScore: '105', awayTeamScore: '110', opponent: home };
  const payload = { names, events: { '1': details, '2': { ...details, gameDate: '2026-12-31T02:00Z' }, '3': details }, seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: [{ eventId: '1', stats }, { eventId: '1', stats }, { eventId: '2', stats }, { eventId: '3', stats: ['DNP', '—', '—', '—', '—'] }] }] }, { displayName: '2026-27 Preseason', categories: [{ events: [{ eventId: '3', stats }] }] }] };
  const games = feed.parseNbaHistory(payload, selection);
  assert.equal(games.length, 1);
  assert.deepEqual({ points: games[0].points, assists: games[0].assists, threes: games[0].threes, minutes: games[0].minutes }, { points: 28, assists: 0, threes: 4, minutes: 31.5 });
  assert.equal(games[0].playedOn, '2026-12-28');
  assert.deepEqual(games[0].score, { team: 110, opponent: 105 });
  assert.equal(games[0].opponentName, 'Detroit Pistons');
  assert.equal(games[0].closingLines, undefined);
  assert.equal(games[0].fieldGoalAttempts, 19);
  assert.throws(() => feed.parseNbaHistory({}, selection), /not available/);
});

test('public data transport omits credentials, caches reads, refreshes explicitly and does not contact the trading API', async context => {
  const requests = [];
  const mock = context.mock.method(globalThis, 'fetch', async (url, options) => { requests.push({ url, options }); return new Response(JSON.stringify({ events: [event] })); });
  const signal = new AbortController().signal;
  await api.fetchNbaSlate('2026-12-30', signal);
  await api.fetchNbaSlate('2026-12-30', signal);
  assert.equal(mock.mock.calls.length, 1);
  await api.fetchNbaSlate('2026-12-30', signal, true);
  assert.equal(mock.mock.calls.length, 2);
  for (const { url, options } of requests) { assert.match(url, /^https:\/\/site.api.espn.com\//); assert.equal(options.credentials, 'omit'); }
  const abort = new AbortController(); abort.abort();
  await assert.rejects(api.fetchNbaSlate('2026-12-30', abort.signal), { name: 'AbortError' });
  mock.mock.restore();
});

test('initial sports view shows real-data loading and player selection without pretending sample charts are live', context => {
  const mock = context.mock.method(globalThis, 'fetch', () => { throw Error('Server rendering must not fetch data'); });
  const html = render(NbaResearchPage);
  for (const label of ['NBA games and players', 'Loading NBA games', 'Choose a player', 'Previous day', 'Next day', 'Rosters are not confirmed lineups']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /Example Guard|All positions|FICTIONAL PROFILE|\/illustrations\/basketball/);
  assert.equal(mock.mock.calls.length, 0);
});
