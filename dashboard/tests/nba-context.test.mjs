import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { playerRestContext, maximumFga } = await loadModule('../../src/lib/nbaContext.ts');
const { researchGames } = await loadModule('../../src/lib/nbaResearch.ts');
const { NbaContextFilters } = await loadModule('../../src/components/sports/NbaContextFilters.tsx');
const { parseNbaHistory } = await loadModule('../../src/lib/nbaFeed.ts');
const base = { location: 'home', minutes: 30, points: 20, rebounds: 5, assists: 4, threes: 2, opponentId: 'A' };
const games = ['2026-03-07', '2026-03-08', '2026-03-10', '2026-03-11'].map((playedOn, index) => ({ ...base, game: index + 1, playedOn, fieldGoalAttempts: [12, 20, null, 8][index] }));
const props = { b2bOnly: false, restAvailable: true, fgaRange: [0, 20], maximumFga: 20, onB2bChange() {}, onFgaChange() {} };
const elements = element => React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : [];

test('player B2B uses complete appearance dates before lookback and H2H, including DST boundaries', () => {
  const history = games.map(game => ({ ...game, opponentId: game.game === 1 ? 'B' : 'A' }));
  const before = JSON.stringify(history);
  assert.deepEqual([...playerRestContext(history).b2bGames], [2, 4]);
  assert.equal(playerRestContext([games[0]]).available, false);
  assert.deepEqual(researchGames(history, 3, [0, Infinity], 'all', 'A', { b2bOnly: true }).map(game => game.game), [2, 4]);
  assert.deepEqual(researchGames(history, 1, [0, Infinity], 'all', null, { b2bOnly: true }).map(game => game.game), [4]);
  assert.equal(JSON.stringify(history), before);
  assert.equal(playerRestContext([{ ...base, game: 1, playedOn: '2026-02-30' }]).available, false);
});

test('FGA ranges include both endpoints, exclude missing attempts when active, and combine with existing filters', () => {
  assert.equal(maximumFga([...games, { ...base, game: 5, fieldGoalAttempts: -5 }]), 20);
  assert.equal(researchGames(games, 'max').length, 4);
  assert.deepEqual(researchGames(games, 'max', [0, Infinity], 'all', null, { fgaRange: [12, 20] }).map(game => game.game), [1, 2]);
  assert.deepEqual(researchGames(games, 'max', [0, Infinity], 'all', null, { fgaRange: [8, 12] }).map(game => game.game), [1, 4]);
  assert.deepEqual(researchGames(games, 'max', [0, Infinity], 'all', null, { fgaRange: [12, 20], b2bOnly: true }).map(game => game.game), [2]);
  const zero = [{ ...base, game: 1, fieldGoalAttempts: 0 }, { ...base, game: 2 }];
  assert.deepEqual(researchGames(zero, 'max', [0, Infinity], 'all', null, { fgaRange: [0, 0] }).map(game => game.game), [1]);
});

test('context controls propagate B2B and bounded whole FGA values while missing defensive data stays explicit', () => {
  const calls = [];
  const view = NbaContextFilters({ ...props, onB2bChange: value => calls.push(value), onFgaChange: value => calls.push(value) });
  const controls = elements(view);
  controls.find(node => node.type === 'button' && node.props.children === 'B2B').props.onClick();
  const slider = controls.find(node => node.props.label === 'Field-goal attempts');
  slider.props.onChange([8, 16]);
  assert.deepEqual(calls, [true, [8, 16]]);
  const unavailable = elements(NbaContextFilters({ ...props, restAvailable: false, maximumFga: 0 }));
  assert.equal(unavailable.find(node => node.type === 'button' && node.props.children === 'B2B').props.disabled, true);
  const unavailableHtml = renderToStaticMarkup(React.createElement(NbaContextFilters, { ...props, restAvailable: false, maximumFga: 0 }));
  assert.equal((unavailableHtml.match(/type="range"[^>]*disabled=""/g) ?? []).length, 2);
  const html = renderToStaticMarkup(React.createElement(NbaContextFilters, props));
  assert.match(html, /Defense versus position unavailable/);
  assert.match(html, /No data/);
});

test('missing and malformed FGA values stay unknown rather than becoming zero or discarding a valid game', () => {
  const selection = { player: { id: '1' }, matchup: { season: 2027, seasonType: 2, startsAt: '2026-12-31T00:00Z' } };
  const names = ['minutes', 'points', 'totalRebounds', 'assists', 'threePointFieldGoalsMade', 'fieldGoalsMade-fieldGoalsAttempted'];
  for (const [attempts, expected] of [[undefined, null], ['—', null], ['15-3', null], ['0-0', 0], ['8-19', 19]]) {
    const payload = { names, events: { '1': { gameDate: '2026-12-29T00:00Z', atVs: 'vs' } }, seasonTypes: [{ displayName: '2026-27 Regular Season', categories: [{ events: [{ eventId: '1', stats: ['30', '20', '5', '4', '2', attempts] }] }] }] };
    const result = parseNbaHistory(payload, selection);
    assert.equal(result.length, 1);
    assert.equal(result[0].fieldGoalAttempts, expected);
  }
});
