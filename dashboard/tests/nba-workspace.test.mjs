import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { NbaFilters } = await loadModule('../../src/components/sports/NbaFilters.tsx');
const { NbaPlayerSummary } = await loadModule('../../src/components/sports/NbaPlayerSummary.tsx');
const { NbaChartPlot } = await loadModule('../../src/components/sports/NbaStatChart.tsx');
const { NbaGameLog } = await loadModule('../../src/components/sports/NbaGameLog.tsx');
const { NbaResearchPage } = await loadModule('../../src/components/sports/NbaResearchPage.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const render = (Component, props = {}) => renderToStaticMarkup(React.createElement(Component, props));
const profile = NBA_DEMO_PROFILES[0];

function elements(element) {
  if (!React.isValidElement(element)) return [];
  return [element, ...React.Children.toArray(element.props.children).flatMap(elements)];
}

function filterProps(overrides = {}) {
  return { lineInput: '25', window: 20, season: 'current', currentSeason: 2027, h2h: false, opponent: null, matchingGames: 10, minutesRange: [0, 38], maximumMinutes: 38, location: 'all', side: 'over', onLineChange() {}, onWindowChange() {}, onSeasonChange() {}, onH2hChange() {}, onMinutesChange() {}, onLocationChange() {}, onSideChange() {}, onReset() {}, onClose() {}, ...overrides };
}

test('sports workspace exposes the player browser, interactive chart and working filter panel without trading controls', () => {
  const html = render(NbaResearchPage, { initialProfile: profile });
  for (const label of ['NBA games and players', 'Player statistic', 'Research filters', 'Game chart', 'Minutes range', 'Location', 'Home / away']) assert.ok(html.includes(label), label);
  assert.match(html, /aria-expanded="true" aria-controls="nba-filters"/);
  assert.match(html, /fictional profiles, not real NBA player stats/);
  assert.doesNotMatch(html, /Start bot|Place bet|guaranteed|Def vs|Confirmed lineup/);
});

test('over and under percentages describe filtered game results and count exact-line games separately', () => {
  const props = { profile, metric: 'points', games: profile.games.slice(-5), line: 26 };
  const over = render(NbaPlayerSummary, { ...props, side: 'over' });
  const under = render(NbaPlayerSummary, { ...props, side: 'under' });
  assert.match(over, /Games over line/);
  assert.match(over, />60%<\/strong>/);
  assert.match(over, /3 \/ 5 games/);
  assert.match(under, /Games under line/);
  assert.match(under, />20%<\/strong>/);
  assert.match(under, /1 \/ 5 games/);
});

test('empty or missing comparison data never becomes a zero percent success claim', () => {
  for (const props of [{ games: [], line: 26 }, { games: profile.games, line: null }]) {
    const html = render(NbaPlayerSummary, { profile, metric: 'points', side: 'over', ...props });
    assert.match(html, /No comparison/);
    assert.doesNotMatch(html, /NaN|Infinity|>0%<\/strong>/);
  }
});

test('selecting chart bars works with click, Enter and Space, while other keys do not change the game', () => {
  const calls = [], prevented = [];
  const chart = NbaChartPlot({ games: profile.games, metric: 'points', line: 24.5, variant: 'workspace', selectedGame: 3, onSelectGame: value => calls.push(value) });
  const bars = elements(chart).filter(node => node.props.role === 'button');
  assert.equal(bars.length, 10);
  assert.equal(bars.filter(bar => bar.props['aria-pressed']).length, 1);
  assert.equal(bars[2].props['aria-pressed'], true);
  bars[0].props.onClick();
  for (const key of ['Enter', ' ', 'ArrowRight']) bars[1].props.onKeyDown({ key, preventDefault: () => prevented.push(key) });
  assert.deepEqual(calls, [1, 2, 2]);
  assert.deepEqual(prevented, ['Enter', ' ']);
});

test('line adjustment buttons respect the supported bounds and do not enable actions for invalid lines', () => {
  for (const [lineInput, decreaseDisabled, increaseDisabled] of [['0', true, false], ['200', false, true], ['', true, false], ['bad', true, true]]) {
    const controls = elements(NbaFilters(filterProps({ lineInput }))).filter(node => node.type === 'button');
    const decrease = controls.find(node => node.props['aria-label'] === 'Decrease comparison line by 0.5');
    const increase = controls.find(node => node.props['aria-label'] === 'Increase comparison line by 0.5');
    assert.equal(decrease.props.disabled, decreaseDisabled);
    assert.equal(increase.props.disabled, increaseDisabled);
  }
  const calls = [];
  const buttons = elements(NbaFilters(filterProps({ onLineChange: value => calls.push(value) }))).filter(node => node.type === 'button');
  buttons.find(node => node.props['aria-label'] === 'Decrease comparison line by 0.5').props.onClick();
  buttons.find(node => node.props['aria-label'] === 'Increase comparison line by 0.5').props.onClick();
  assert.deepEqual(calls, ['24.5', '25.5']);
});

test('an empty comparison line can be initialized with plus and then exposes the draggable chart label', () => {
  const calls = [];
  const controls = elements(NbaFilters(filterProps({ lineInput: '', onLineChange: value => calls.push(value) })));
  const plus = controls.find(node => node.props['aria-label'] === 'Increase comparison line by 0.5');
  assert.equal(plus.props.disabled, false);
  plus.props.onClick();
  assert.deepEqual(calls, ['0.5']);
  const html = render(NbaChartPlot, { games: profile.games, metric: 'points', line: Number(calls[0]), onLineChange() {} });
  assert.match(html, /aria-label="Chart comparison line"/);
  assert.match(html, /aria-valuenow="0.5"/);
});

test('controlled filters show effective selections and propagate the selected window and minutes', () => {
  const calls = [];
  const controls = elements(NbaFilters(filterProps({ window: 5, minutesRange: [20, 35], side: 'under', onWindowChange: value => calls.push(['window', value]), onMinutesChange: value => calls.push(['minutes', value]) })));
  const buttons = controls.filter(node => node.type === 'button');
  const last5 = buttons.find(node => node.props['aria-label'] === 'Last 5');
  assert.equal(last5.props['aria-pressed'], true);
  last5.props.onClick();
  const minutes = controls.find(node => Array.isArray(node.props.minutes));
  assert.deepEqual(minutes.props.minutes, [20, 35]);
  assert.equal(minutes.props.maximumMinutes, 38);
  minutes.props.onMinutesChange([25, 32]);
  assert.equal(buttons.find(node => node.props.children === 'Under').props['aria-pressed'], true);
  assert.deepEqual(calls, [['window', 5], ['minutes', [25, 32]]]);
});

test('chart selection has an equivalent control in the game log and preserves a single selected game', () => {
  const html = render(NbaGameLog, { name: profile.name, games: profile.games, metric: 'points', line: 24.5, selectedGame: profile.games[2], onSelectGame() {} });
  assert.equal((html.match(/data-selected="true"/g) ?? []).length, 1);
  assert.match(html, /aria-pressed="true">Game 3<\/button>/);
  assert.match(html, /nba-result-below/);
  assert.match(html, /nba-result-above/);
});
