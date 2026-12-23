import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { NbaFilterGroupsPanel } = await loadModule('../../src/components/sports/NbaFilterGroups.tsx');
const { NbaGameCountStepper } = await loadModule('../../src/components/sports/NbaGameCount.tsx');
const { NbaAppliedFilters } = await loadModule('../../src/components/sports/NbaAppliedFilters.tsx');
const { appliedNbaFilters } = await loadModule('../../src/lib/nbaAppliedFilters.ts');
const { parseGameCount, mergeSeasonGames } = await loadModule('../../src/lib/nbaFilters.ts');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const elements = element => React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : [];
const context = { b2bOnly: true, restAvailable: true, onB2bChange() {}, fgaRange: [12, 30], maximumFga: 30, fgaAvailable: true, onFgaChange() {} };
const props = { id: 'groups', group: 'all', query: '', open: null, minutes: [10, 35], maximumMinutes: 40, onMinutesChange() {}, h2h: false, opponent: { id: '1', code: 'ATL', name: 'Atlanta Hawks', logo: null }, onH2hChange() {}, context, onGroup() {}, onQuery() {}, onOpen() {} };

test('filter groups support keyboard selection, opening tiles, searching, and explicit unavailable data', () => {
  const calls = [];
  const controls = elements(NbaFilterGroupsPanel({ ...props, onGroup: value => calls.push(value), onOpen: value => calls.push(value) }));
  controls.find(node => node.props.role === 'tab').props.onKeyDown({ key: 'ArrowRight', preventDefault() {}, currentTarget: {} });
  controls.find(node => node.props.className === 'nba-filter-tile').props.onClick();
  assert.deepEqual(calls, ['matchup', 'minutes']);
  const searched = render(NbaFilterGroupsPanel, { ...props, query: 'field goal' });
  assert.match(searched, /FGA filter: 12–30/);
  assert.doesNotMatch(searched, /Minutes range filter/);
  const shots = render(NbaFilterGroupsPanel, { ...props, group: 'shooting', open: 'fga' });
  assert.match(shots, /Field-goal attempts from/);
  assert.match(shots, /Field-goal attempts to/);
  assert.doesNotMatch(shots, /Head to head filter/);
  const all = render(NbaFilterGroupsPanel, props);
  assert.match(all, /Defense \/ position filter: No data/);
  assert.doesNotMatch(all, /Game context/);
  const minutes = render(NbaFilterGroupsPanel, { ...props, open: 'minutes' });
  assert.equal((minutes.match(/type="range"/g) ?? []).length, 2);
});

test('custom game counts permit positive whole values and preserve the last valid value while editing', () => {
  for (const [value, expected] of [['37', 37], ['1', 1], ['200', 200], ['', null], ['0', null], ['3.5', null], ['201', null], ['bad', null]]) assert.equal(parseGameCount(value), expected);
  const changes = [], drafts = [];
  const tree = NbaGameCountStepper({ value: 20, available: 82, draft: null, onDraft: value => drafts.push(value), onChange: value => changes.push(value) });
  const controls = elements(tree);
  controls.find(node => node.props['aria-label'] === 'Use one fewer game').props.onClick();
  controls.find(node => node.props['aria-label'] === 'Use one more game').props.onClick();
  const input = controls.find(node => node.type === 'input');
  input.props.onChange({ target: { value: '' } });
  input.props.onChange({ target: { value: '37' } });
  input.props.onBlur();
  assert.deepEqual(changes, [19, 21, 37]);
  assert.equal(drafts.at(-1), null);
  const max = elements(NbaGameCountStepper({ value: 'max', available: 82, draft: null, onDraft() {}, onChange: value => changes.push(value) }));
  max.find(node => node.props['aria-label'] === 'Use one fewer game').props.onClick();
  assert.equal(changes.at(-1), 81);
  const empty = elements(NbaGameCountStepper({ value: 'max', available: 0, draft: null, onDraft() {}, onChange: value => changes.push(value) }));
  assert.equal(empty.find(node => node.type === 'input').props.value, '');
  empty.find(node => node.props['aria-label'] === 'Use one more game').props.onClick();
  assert.equal(changes.at(-1), 1);
  const capped = elements(NbaGameCountStepper({ value: 'max', available: 264, draft: null, onDraft() {}, onChange: value => changes.push(value) }));
  assert.equal(capped.find(node => node.type === 'input').props.value, 200);
  assert.equal(capped.find(node => node.props['aria-label'] === 'Use one more game').props.disabled, true);
  capped.find(node => node.props['aria-label'] === 'Use one fewer game').props.onClick();
  assert.equal(changes.at(-1), 199);
});

test('applied chart filters describe every effective restriction and each removal emits only its own ID', () => {
  const state = { season: 'previous', currentSeason: 2027, window: 37, line: 24.5, side: 'under', metric: 'PTS', location: 'away', h2h: true, opponentCode: 'ATL', minutes: [10, 35], maximumMinutes: 40, b2bOnly: true, fgaRange: [12, 30], maximumFga: 30 };
  const filters = appliedNbaFilters(state);
  assert.deepEqual(filters.map(filter => filter.id), ['season', 'games', 'location', 'h2h', 'minutes', 'b2b', 'fga']);
  assert.ok(filters.every(filter => filter.id !== 'line'));
  assert.ok(filters.some(filter => filter.label === 'Last 37'));
  const calls = [];
  const buttons = elements(NbaAppliedFilters({ filters, onRemove: id => calls.push(id) })).filter(node => node.type === 'button');
  buttons.find(button => button.props['aria-label'].includes('H2H')).props.onClick();
  assert.deepEqual(calls, ['h2h']);
  assert.deepEqual(appliedNbaFilters({ ...state, season: 'all', window: 'max', line: null, location: 'all', h2h: false, minutes: [0, 40], b2bOnly: false, fgaRange: [0, 30] }), []);
});

test('multi-season games merge chronologically, deduplicate event IDs, and retain unique selection IDs', () => {
  const old = [{ game: 1, season: 2026, eventId: '1' }, { game: 2, season: 2026, eventId: '2' }];
  const recent = [{ game: 1, season: 2027, eventId: '3' }];
  const merged = mergeSeasonGames([recent, old, recent]);
  assert.deepEqual(merged.map(game => game.eventId), ['1', '2', '3']);
  assert.deepEqual(merged.map(game => game.game), [1, 2, 3]);
  assert.equal(recent[0].game, 1);
});
