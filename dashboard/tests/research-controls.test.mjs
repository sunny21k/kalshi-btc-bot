import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { comparisonOutcome } = await loadModule('../../src/lib/nbaResearch.ts');
const { lineFromDrag, lineFromKey } = await loadModule('../../src/lib/lineDrag.ts');
const { nextOptionIndex, findOptionIndex } = await loadModule('../../src/lib/selectMenu.ts');
const { SelectMenu } = await loadModule('../../src/components/ui/SelectMenu.tsx');
const { LineScrubber } = await loadModule('../../src/components/ui/LineScrubber.tsx');
const { NbaStatChart } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { NbaGameLog } = await loadModule('../../src/components/sports/NbaGameLog.tsx');
const { NbaResearchPage } = await loadModule('../../src/components/sports/NbaResearchPage.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const render = (Component, props = {}) => renderToStaticMarkup(React.createElement(Component, props));

test('comparison outcomes reverse for Under while exact-line and missing-line results stay separate', () => {
  for (const [value, over, under] of [[30,'match','miss'], [20,'miss','match'], [26,'push','push']]) {
    assert.equal(comparisonOutcome(value, 26, 'over'), over);
    assert.equal(comparisonOutcome(value, 26, 'under'), under);
  }
  for (const side of ['over','under']) {
    assert.equal(comparisonOutcome(0, 0, side), 'push');
    assert.equal(comparisonOutcome(30, null, side), 'neutral');
  }
});

test('Under chart bars mark below-line games as matches without changing the actual Over/Under labels', () => {
  const games = NBA_DEMO_PROFILES[0].games.slice(-5);
  const html = render(NbaStatChart, { games, metric: 'points', line: 26, side: 'under' });
  assert.equal((html.match(/<rect[^>]*data-outcome="match"/g) ?? []).length, 1);
  assert.equal((html.match(/<rect[^>]*data-outcome="miss"/g) ?? []).length, 3);
  assert.equal((html.match(/<rect[^>]*data-outcome="push"/g) ?? []).length, 1);
  assert.match(html, /class="nba-bar-below" data-outcome="match"/);
  assert.match(html, /class="nba-bar-above" data-outcome="miss"/);
  assert.match(html, /Under \(26\)/);
});

test('Under game-log results use the same match and miss classification as the chart', () => {
  const profile = NBA_DEMO_PROFILES[0];
  const html = render(NbaGameLog, { name: profile.name, games: profile.games.slice(-5), metric: 'points', line: 26, side: 'under', selectedGame: null, onSelectGame() {} });
  assert.equal((html.match(/<tr[^>]*data-outcome="match"/g) ?? []).length, 1);
  assert.equal((html.match(/<tr[^>]*data-outcome="miss"/g) ?? []).length, 3);
  assert.equal((html.match(/<tr[^>]*data-outcome="push"/g) ?? []).length, 1);
});

test('vertical line drags move in half-point steps, ignore jitter, and stop at the supported bounds', () => {
  assert.equal(lineFromDrag(24.5, -16), 25.5);
  assert.equal(lineFromDrag(24.5, 16), 23.5);
  assert.equal(lineFromDrag(24.5, 7), 24.5);
  assert.equal(lineFromDrag(24.5, -7), 24.5);
  assert.equal(lineFromDrag(24.2, 0), 24.2);
  assert.equal(lineFromDrag(0, 1000), 0);
  assert.equal(lineFromDrag(200, -1000), 200);
  assert.equal(lineFromDrag(100, -10000), 200);
});

test('keyboard line adjustments use the same bounds and half-point units as dragging', () => {
  assert.equal(lineFromKey(24.5, 'ArrowUp'), 25);
  assert.equal(lineFromKey(24.5, 'ArrowDown'), 24);
  assert.equal(lineFromKey(24.5, 'PageUp'), 29.5);
  assert.equal(lineFromKey(24.5, 'PageDown'), 19.5);
  assert.equal(lineFromKey(24.5, 'Home'), 0);
  assert.equal(lineFromKey(24.5, 'End'), 200);
  assert.equal(lineFromKey(0, 'ArrowDown'), 0);
  assert.equal(lineFromKey(200, 'ArrowUp'), 200);
  assert.equal(lineFromKey(24.5, 'Escape'), null);
});

test('line scrubbers expose vertical slider values including zero, and disable missing values', () => {
  const html = render(LineScrubber, { value: 0, label: 'Points line', unit: 'PTS', onChange() {} });
  assert.match(html, /role="slider"/);
  assert.match(html, /aria-orientation="vertical"/);
  assert.match(html, /aria-valuenow="0"/);
  assert.doesNotMatch(html, /disabled/);
  const missing = render(LineScrubber, { value: null, label: 'Points line', onChange() {} });
  assert.match(missing, /disabled/);
  assert.doesNotMatch(missing, /aria-valuenow/);
});

test('custom menu navigation wraps, supports Home/End and type-ahead, and handles an empty list', () => {
  assert.equal(nextOptionIndex(2, 'ArrowDown', 3), 0);
  assert.equal(nextOptionIndex(0, 'ArrowUp', 3), 2);
  assert.equal(nextOptionIndex(1, 'Home', 3), 0);
  assert.equal(nextOptionIndex(0, 'End', 3), 2);
  assert.equal(nextOptionIndex(0, 'ArrowDown', 0), -1);
  assert.equal(findOptionIndex(['Home & away', 'Home', 'Away'], 'aw'), 2);
  assert.equal(findOptionIndex(['Guard', 'Wing', 'Center'], 'W'), 1);
  assert.equal(findOptionIndex(['Guard'], 'center'), -1);
});

test('custom menus display their effective value with an accessible menu trigger instead of a native select', () => {
  const html = render(SelectMenu, { label: 'Location', value: 'away', options: [{ value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }], onChange() {} });
  assert.match(html, /aria-label="Location"/);
  assert.match(html, /aria-haspopup="listbox"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, />Away<\/span>/);
  assert.doesNotMatch(html, /<select|<option/);
});

test('the research desk connects four draggable lines, custom filter menus, and local contextual images', () => {
  const html = render(NbaResearchPage);
  assert.equal((html.match(/role="slider"/g) ?? []).length, 4);
  assert.equal((html.match(/aria-haspopup="listbox"/g) ?? []).length, 2);
  for (const subject of ['basketball', 'players', 'ledger']) assert.ok(html.includes(`/illustrations/${subject}.svg`), subject);
  assert.doesNotMatch(html, /<select|<option/);
});
