import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { readAppLocation, pageBrand } = await loadModule('../../src/lib/navigation.ts');
const { BRANDS } = await loadModule('../../src/content/brands.ts');
const { DashboardHeader } = await loadModule('../../src/components/layout/DashboardHeader.tsx');
const { LandingPage } = await loadModule('../../src/components/home/LandingPage.tsx');
const { SportsLandingPage } = await loadModule('../../src/components/sports/SportsLandingPage.tsx');
const { NbaResearchPage } = await loadModule('../../src/components/sports/NbaResearchPage.tsx');
const { NbaStatChart } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const { researchGames, researchSummary, parseResearchLine } = await loadModule('../../src/lib/nbaResearch.ts');
const { App } = await loadModule('../../src/App.tsx');
const render = (Component, props = {}) => renderToStaticMarkup(React.createElement(Component, props));
const headerProps = { theme: 'dark', onToggleTheme() {}, onUpdateResults() {}, onStopRefresh() {}, syncRequestPending: false, stopRequestPending: false };

test('canonical sports/trading paths and old trading bookmarks resolve to the correct area', () => {
  for (const [path, page, area] of [
    ['/', 'home', 'hub'], ['/sports', 'sports', 'sports'], ['/sports/nba/', 'nba', 'sports'],
    ['/trading', 'trading', 'trading'], ['/trading/bots', 'bots', 'trading'], ['/trading/live', 'live', 'trading'],
    ['/trading/info/faq', 'info', 'trading'], ['/bots', 'bots', 'trading'], ['/live', 'live', 'trading'], ['/info/updates', 'info', 'trading'],
  ]) {
    assert.equal(readAppLocation(path).page, page, path);
    assert.equal(pageBrand(page), area, path);
  }
  assert.equal(readAppLocation('/trading/info/updates').section, 'updates');
});

test('unimplemented sports and unknown paths never fall through into a bot workspace', () => {
  for (const path of ['/sports/nfl', '/sports/nba/unknown', '/trading/unknown', '/trading/bots/unknown', '/live/unknown', '/bots/unknown', '/somewhere']) {
    assert.equal(readAppLocation(path).page, 'not-found', path);
  }
});

test('each area has a distinct identity, context links and clear area switching', () => {
  for (const [activePage, area] of [['home','hub'],['sports','sports'],['nba','sports'],['trading','trading'],['bots','trading']]) {
    const html = render(DashboardHeader, { ...headerProps, activePage });
    assert.ok(html.includes(`aria-label="${BRANDS[area].name} home"`));
    assert.ok(html.includes(`brand-mark-${area}`));
    assert.match(html, /aria-label="Research areas"/);
    assert.match(html, /href="\/sports"/);
    assert.match(html, /href="\/trading"/);
    if (area !== 'trading') assert.doesNotMatch(html, /Update results|Stop refresh|href="\/trading\/bots"/);
    if (area === 'sports') assert.match(html, /href="\/sports\/nba"/);
  }
});

test('hub and sports research pages are independent of account or trading API requests', context => {
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw Error('Research pages must not contact trading APIs'); });
  const home = render(LandingPage);
  assert.match(home, /Research the game/);
  assert.match(home, /Enter Baseline/);
  assert.match(home, /Enter Marketdesk/);
  assert.match(home, /Sportsbook lines are not connected/i);
  const sports = render(SportsLandingPage);
  assert.match(sports, /Sports research/);
  assert.match(sports, /NBA schedules/);
  assert.match(sports, /href="\/sports\/nba"/);
  assert.match(sports, /Choose a player/);
  assert.doesNotMatch(sports, />Start<|>Place bet<|>Buy<|>Sell</);
  assert.equal(fetch.mock.calls.length, 0);
});

test('the NBA workspace labels its examples and exposes the actual research controls and game log', context => {
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw Error('Demo must be offline'); });
  const html = render(NbaResearchPage, { initialProfile: NBA_DEMO_PROFILES[0] });
  assert.match(html, /fictional profiles, not real NBA player stats/);
  for (const label of ['Points','Rebounds','Assists','Threes','Last 5','Last 10','Comparison line','Minutes range','Home &amp; away','Example game log']) assert.ok(html.includes(label), label);
  assert.match(html, /Game 10/);
  assert.match(html, /Game 1</);
  assert.doesNotMatch(html, /href="\/api|>Place bet<|>Start bot</);
  assert.equal(fetch.mock.calls.length, 0);
});

test('NBA research calculations respect the recent window, minutes, location and pushes without changing data', () => {
  const profile = NBA_DEMO_PROFILES[0], before = JSON.stringify(profile);
  const lastFive = researchGames(profile.games, 5);
  const summary = researchSummary(lastFive, 'points', 26);
  assert.equal(summary.count, 5);
  assert.equal(summary.average, 27.4);
  assert.equal(summary.above, 3);
  assert.equal(summary.below, 1);
  assert.equal(summary.on, 1);
  assert.deepEqual(researchGames(profile.games, 5, [35, 38], 'home').map(game => game.game), [6,10]);
  assert.equal(JSON.stringify(profile), before);
});

test('empty filters and blank/invalid lines never invent zero averages or comparison results', () => {
  for (const value of ['', ' ', '-1', 'bad', 'Infinity', '201', '24.2']) assert.equal(parseResearchLine(value), null);
  assert.equal(parseResearchLine('0'), 0);
  assert.equal(parseResearchLine('25'), 25);
  assert.equal(parseResearchLine('24.5'), 24.5);
  const empty = researchSummary([], 'points', null);
  assert.equal(empty.average, null);
  assert.equal(empty.averageMinutes, null);
  assert.equal(empty.above, null);
  assert.equal(empty.count, 0);
});

test('NBA bars distinguish overs, unders and exact-line results and stay neutral without a line', () => {
  const games = NBA_DEMO_PROFILES[0].games.slice(-5);
  const compared = render(NbaStatChart, { games, metric: 'points', line: 26 });
  assert.equal((compared.match(/class="nba-bar-above"/g) ?? []).length, 3);
  assert.equal((compared.match(/class="nba-bar-below"/g) ?? []).length, 1);
  assert.equal((compared.match(/class="nba-bar-push"/g) ?? []).length, 1);
  assert.match(compared, /Over \(26\)/);
  assert.match(compared, /Under \(26\)/);
  assert.match(compared, /On the line \(26\)/);
  const neutral = render(NbaStatChart, { games, metric: 'points', line: null });
  assert.equal((neutral.match(/class="nba-bar-neutral"/g) ?? []).length, games.length);
  assert.doesNotMatch(neutral, /nba-bar-above|nba-bar-below|nba-bar-push|EXAMPLE LINE/);
});

test('NBA table result labels and chart legend use the same comparison as the plotted game', () => {
  const html = render(NbaResearchPage, { initialProfile: NBA_DEMO_PROFILES[0] });
  assert.match(html, /nba-over-count[^>]*>[^<]*<i[^>]*nba-legend-above[^>]*><\/i>Over line:/);
  assert.match(html, /nba-under-count[^>]*>[^<]*<i[^>]*nba-legend-below[^>]*><\/i>Under line:/);
  const rows = [...html.matchAll(/<tr class="nba-result-(above|below|push)"[^>]*>(.*?)<\/tr>/g)];
  assert.equal(rows.length, 10);
  for (const [, result, row] of rows) {
    const label = { above: 'Over', below: 'Under', push: 'On the line' }[result];
    assert.ok(row.includes(`<span class="nba-result-label">${label}</span>`));
  }
});

test('direct sports and unknown pages cannot expose bot controls before backend data loads', context => {
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  context.after(() => { if (oldWindow) Object.defineProperty(globalThis,'window',oldWindow); else delete globalThis.window; if (oldStorage) Object.defineProperty(globalThis,'localStorage',oldStorage); else delete globalThis.localStorage; });
  Object.defineProperty(globalThis,'localStorage',{ configurable:true, value:{getItem:()=> 'dark'} });
  const fetch = context.mock.method(globalThis,'fetch',()=> { throw Error('No trading requests'); });
  for (const path of ['/sports','/sports/nba','/sports/nfl']) {
    Object.defineProperty(globalThis,'window',{ configurable:true, value:{location:{pathname:path}} });
    const html=render(App);
    assert.doesNotMatch(html,/Waiting for the bot server|Loading bot dashboard|Update results/);
    assert.match(html, path === '/sports/nfl' ? /This page does not exist/ : /Baseline/);
  }
  assert.equal(fetch.mock.calls.length,0);
});
