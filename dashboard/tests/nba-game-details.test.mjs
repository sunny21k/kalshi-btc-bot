import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { gameDate, gameScore, sportsbookClosingLines, americanOdds, gameTooltipPosition } = await loadModule('../../src/lib/nbaGameDetails.ts');
const { NbaGameDetails } = await loadModule('../../src/components/sports/NbaGameDetails.tsx');
const { NbaChartPlot, NbaStatChart } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const profile = NBA_DEMO_PROFILES[0], game = profile.games[2];
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const props = { game, name: profile.name, metric: 'points', line: 24.5, side: 'over' };
function elements(element) {
  return React.isValidElement(element) ? [element, ...React.Children.toArray(element.props.children).flatMap(elements)] : [];
}

test('game dates are stable calendar dates and invalid dates never roll into another month', () => {
  assert.equal(gameDate('2026-12-04'), 'Dec 4, 2026');
  assert.equal(gameDate('2026-12-04', true), 'Dec 4');
  for (const date of [null, undefined, '', '2026-02-30', '2026-13-01', '12/04/2026']) assert.equal(gameDate(date), 'Date not recorded');
});

test('team score and margin use the player team perspective independently of the prop result', () => {
  assert.deepEqual(gameScore({ ...game, score: { team: 98, opponent: 106 } }), { label: 'Lost', short: 'L', margin: 8, score: '98–106' });
  assert.equal(gameScore({ ...game, score: { team: 110, opponent: 98 } }).margin, 12);
  for (const score of [null, { team: 0, opponent: 0 }, { team: NaN, opponent: 5 }, { team: -1, opponent: 105 }, { team: 105.5, opponent: 102 }]) assert.equal(gameScore({ ...game, score }), null);
});

test('closing lines stay metric-specific and are never replaced by the editable comparison line', () => {
  const detailed = { ...game, closingLines: { points: [{ book: 'Recorded book', line: 28.5, overOdds: -110, underOdds: 105, source: 'recorded' }, { book: 'Sample book', line: 29.5, source: 'example' }, { book: 'Bad line', line: Infinity, source: 'recorded' }], assists: [{ book: 'Other metric', line: 6.5, source: 'recorded' }] } };
  assert.equal(sportsbookClosingLines(detailed, 'points').length, 2);
  const html = render(NbaGameDetails, { ...props, game: detailed, line: 35.5 });
  assert.match(html, /Over 35.5/);
  assert.match(html, /Recorded book/);
  assert.match(html, />28.5<\/td>/);
  assert.match(html, /Sample book<small>Example/);
  assert.doesNotMatch(html, /Other metric|Bad line|Not recorded/);
  assert.equal(americanOdds(-110), '-110');
  assert.equal(americanOdds(105), '+105');
  for (const value of [null, undefined, NaN, Infinity, 0, 25]) assert.equal(americanOdds(value), '—');
});

test('example game cards show selected prop, opponent, minutes, score, and explicit missing sportsbook data', () => {
  const html = render(NbaGameDetails, props);
  for (const value of ['EXAMPLE GAME', 'Dec 9, 2026', 'Atlanta Hawks', 'Minutes', '>36<', 'Team won by 6', '121–115', 'Not recorded for this game.', 'Player box score']) assert.ok(html.includes(value), value);
  const assists = render(NbaGameDetails, { ...props, metric: 'assists', compact: true, side: 'under', line: 8.5 });
  assert.match(assists, /Assists/);
  assert.match(assists, /data-outcome="match"/);
  assert.doesNotMatch(assists, /Player box score/);
  const missing = render(NbaGameDetails, { ...props, game: { ...game, playedOn: null, opponent: null, score: null } });
  assert.match(missing, /Date not recorded/);
  assert.match(missing, /Opponent not recorded/);
  assert.match(missing, /Final score not recorded/);
});

test('chart labels show local opponent logos, matchup location, and dates instead of only game numbers', () => {
  const html = render(NbaStatChart, { games: profile.games, metric: 'points', line: 24.5, variant: 'workspace', name: profile.name });
  assert.equal((html.match(/<image /g) ?? []).length, 10);
  assert.match(html, /href="\/teams\/nba\/LAL.svg"/);
  assert.match(html, /@ LAL/);
  assert.match(html, /vs MIA/);
  assert.match(html, /Dec 4/);
  assert.match(html, /at Los Angeles Lakers/);
  assert.doesNotMatch(html, /https:\/\//);
});

test('pointer, focus, click and keyboard inspect the same game and Escape dismisses the preview', () => {
  const inspected = [], selected = [];
  let dismissed = 0, left = 0;
  const anchor = {};
  const chart = NbaChartPlot({ games: profile.games, metric: 'points', line: 24.5, variant: 'workspace', inspectedGame: 3, tooltipId: 'game-preview', onSelectGame: game => selected.push(game), onInspectGame: (game, target) => inspected.push([game, target]), onLeaveGame: () => left++, onDismiss: () => dismissed++ });
  const bars = elements(chart).filter(element => element.props.role === 'button');
  assert.equal(bars[2].props['aria-describedby'], 'game-preview');
  assert.equal(bars[0].props['aria-describedby'], undefined);
  bars[2].props.onPointerEnter({ pointerType: 'mouse', currentTarget: anchor });
  bars[2].props.onPointerEnter({ pointerType: 'touch', currentTarget: anchor });
  bars[2].props.onFocus({ currentTarget: anchor });
  bars[2].props.onClick({ currentTarget: anchor });
  bars[2].props.onKeyDown({ key: 'Enter', currentTarget: anchor, preventDefault() {} });
  bars[2].props.onKeyDown({ key: 'Escape' });
  bars[2].props.onPointerLeave();
  assert.deepEqual(selected, [3, 3]);
  assert.deepEqual(inspected, Array.from({ length: 4 }, () => [3, anchor]));
  assert.equal(dismissed, 1);
  assert.equal(left, 1);
});

test('preview placement stays in the viewport at chart edges and in small windows', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 320, height: 480 }, { width: 200, height: 200 }]) {
    const size = { width: 292, height: 320 };
    for (const anchor of [{ left: 2, right: 32, top: 20, bottom: 60 }, { left: viewport.width - 32, right: viewport.width - 2, top: viewport.height - 60, bottom: viewport.height - 20 }]) {
      const position = gameTooltipPosition(anchor, size, viewport);
      assert.ok(position.left >= 8 && position.top >= 8);
      assert.ok(position.left + Math.min(size.width, viewport.width - 16) <= viewport.width - 8);
      assert.ok(position.top + Math.min(size.height, viewport.height - 16) <= viewport.height - 8);
    }
  }
  assert.deepEqual(gameTooltipPosition({ left: 300, right: 340, top: 500, bottom: 550 }, { width: 292, height: 320 }, { width: 1440, height: 900 }), { left: 174, top: 170 });
});

test('demo fixtures identify synthetic results and contain no invented sportsbook closing quotes', () => {
  for (const profile of NBA_DEMO_PROFILES) for (const game of profile.games) {
    assert.equal(game.dataSource, 'example');
    assert.ok(gameScore(game));
    assert.notEqual(gameDate(game.playedOn), 'Date not recorded');
    assert.deepEqual(sportsbookClosingLines(game, 'points'), []);
  }
});
