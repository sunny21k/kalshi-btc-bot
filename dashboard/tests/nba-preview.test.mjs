import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { NbaGamePreview } = await loadModule('../../src/components/sports/NbaGamePreview.tsx');
const { NbaChartPlot } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { gameTooltipPosition } = await loadModule('../../src/lib/nbaGameDetails.ts');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const profile = NBA_DEMO_PROFILES[0], game = profile.games[2];
const props = { game, name: profile.name, metric: 'points', line: 24.5, side: 'over' };
const render = overrides => renderToStaticMarkup(React.createElement(NbaGamePreview, { ...props, ...overrides }));

test('compact previews keep game facts, the selected prop, and the comparison distinct', () => {
  const html = render();
  for (const text of ['Example Guard', 'Dec 9', '@ ATL', 'Points', '>31 ', '6.5 above', '>36<', 'W by 6', '121–115', 'Example game', 'Not recorded']) assert.ok(html.includes(text), text);
  const under = render({ metric: 'assists', side: 'under', line: 8.5 });
  assert.match(under, /data-outcome="match"/);
  assert.match(under, /1.5 below/);
  const missing = render({ game: { ...game, opponent: null, playedOn: null, score: null }, line: null });
  assert.match(missing, /Opponent not recorded/);
  assert.match(missing, /Date not recorded/);
  assert.match(missing, /No comparison/);
  assert.doesNotMatch(missing, /W by|L by|NaN/);
});

test('small previews limit book rows and retain the correct side odds without fabricating missing quotes', () => {
  const quotes = [1, 2, 3].map(value => ({ book: `Book ${value}`, line: 28.5, overOdds: -110, underOdds: 105, source: 'recorded' }));
  const html = render({ game: { ...game, closingLines: { points: quotes } }, line: 35.5, side: 'under' });
  assert.match(html, /Under 35.5/);
  assert.equal((html.match(/>28.5<\/strong>/g) ?? []).length, 2);
  assert.equal((html.match(/U \+105/g) ?? []).length, 2);
  assert.match(html, /\+1 book in game details/);
  assert.doesNotMatch(html, /Book 3|O -110|Not recorded/);
  assert.match(render({ game: { ...game, closingLines: { points: quotes } }, metric: 'rebounds' }), /Not recorded/);
});

test('cursor placement follows pointer movement and flips inside all viewport edges', () => {
  const anchor = { left: 200, right: 240, top: 300, bottom: 450 };
  const size = { width: 252, height: 220 }, viewport = { width: 1440, height: 900 };
  assert.deepEqual(gameTooltipPosition(anchor, size, viewport, { x: 350, y: 200 }), { left: 366, top: 216 });
  assert.deepEqual(gameTooltipPosition(anchor, size, viewport, { x: 365, y: 235 }), { left: 381, top: 251 });
  assert.deepEqual(gameTooltipPosition(anchor, size, viewport, { x: 1430, y: 890 }), { left: 1162, top: 654 });
  for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 480 }, { width: 200, height: 200 }]) {
    for (const pointer of [{ x: 1, y: 1 }, { x: viewport.width - 1, y: 1 }, { x: 1, y: viewport.height - 1 }, { x: viewport.width - 1, y: viewport.height - 1 }]) {
      const position = gameTooltipPosition(anchor, size, viewport, pointer);
      assert.ok(position.left >= 8 && position.top >= 8);
      assert.ok(position.left + Math.min(size.width, viewport.width - 16) <= viewport.width - 8);
      assert.ok(position.top + Math.min(size.height, viewport.height - 16) <= viewport.height - 8);
    }
  }
  const keyboard = gameTooltipPosition(anchor, size, viewport);
  assert.deepEqual(gameTooltipPosition(anchor, size, viewport, null), keyboard);
  assert.deepEqual(gameTooltipPosition(anchor, size, viewport, { x: NaN, y: Infinity }), keyboard);
});

test('pointer previews start at the cursor while keyboard focus and Enter use an anchored preview', () => {
  const calls = [], selected = [];
  const anchor = { matches: () => true };
  const plot = NbaChartPlot({ ...props, games: profile.games, variant: 'workspace', onInspectGame: (...args) => calls.push(args), onSelectGame: game => selected.push(game) });
  function elements(element) { return React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : []; }
  const bar = elements(plot).find(element => element.props['data-nba-game'] === 3);
  bar.props.onPointerEnter({ pointerType: 'mouse', clientX: 100, clientY: 120, currentTarget: anchor });
  bar.props.onPointerEnter({ pointerType: 'touch', currentTarget: anchor });
  bar.props.onFocus({ currentTarget: anchor });
  bar.props.onKeyDown({ key: 'Enter', currentTarget: anchor, preventDefault() {} });
  assert.deepEqual(calls, [[3, anchor, { x: 100, y: 120 }], [3, anchor, null], [3, anchor, null]]);
  assert.deepEqual(selected, [3]);
});
