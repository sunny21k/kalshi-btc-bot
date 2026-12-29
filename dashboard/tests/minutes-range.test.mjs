import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { maximumMinutes, normalizeMinutesRange, moveMinutesHandle } = await loadModule('../../src/lib/minutesRange.ts');
const { researchGames } = await loadModule('../../src/lib/nbaResearch.ts');
const { MinutesRangeSlider } = await loadModule('../../src/components/ui/MinutesRangeSlider.tsx');
const { NBA_DEMO_PROFILES } = await loadModule('../../src/content/nbaDemo.ts');
const render = props => renderToStaticMarkup(React.createElement(MinutesRangeSlider, props));

test('minutes limits come from each complete player log, independently of the selected recent window', () => {
  assert.deepEqual(NBA_DEMO_PROFILES.map(profile => maximumMinutes(profile.games)), [38, 36, 35]);
  const games = NBA_DEMO_PROFILES[0].games.map((game, index) => ({ ...game, minutes: index ? game.minutes : 45.5 }));
  assert.equal(maximumMinutes(games), 45.5);
  assert.equal(researchGames(games, 10, [0, maximumMinutes(games)]).length, games.length);
  assert.equal(games[0].minutes, 45.5);
  assert.equal(maximumMinutes(researchGames(games, 5)), 38);
  const fractional = games.map((game, index) => index ? game : { ...game, minutes: 45.2 });
  assert.equal(maximumMinutes(fractional), 45.5);
  assert.equal(researchGames(fractional, 10, [0, maximumMinutes(fractional)]).length, fractional.length);
});

test('empty and invalid minute observations do not fabricate a player maximum', () => {
  assert.equal(maximumMinutes([]), 0);
  const source = NBA_DEMO_PROFILES[0].games[0];
  assert.equal(maximumMinutes([NaN, Infinity, -10].map(minutes => ({ ...source, minutes }))), 0);
});

test('stored ranges clamp safely when a player limit shrinks and keep both handles in order', () => {
  assert.deepEqual(normalizeMinutesRange([30, 40], 35), [30, 35]);
  assert.deepEqual(normalizeMinutesRange([30, 40], 25), [25, 25]);
  assert.deepEqual(normalizeMinutesRange([-10, 100], 38), [0, 38]);
  assert.deepEqual(normalizeMinutesRange([35, 20], 38), [20, 20]);
  assert.deepEqual(normalizeMinutesRange([NaN, Infinity], 38), [0, 38]);
  assert.deepEqual(normalizeMinutesRange([10, 20], 0), [0, 0]);
  assert.deepEqual(normalizeMinutesRange([10.2, 30.7], 38.5), [10, 30.5]);
});

test('dragging either endpoint cannot cross the other endpoint or leave the player range', () => {
  assert.deepEqual(moveMinutesHandle([10, 30], 'lower', 35, 38), [30, 30]);
  assert.deepEqual(moveMinutesHandle([10, 30], 'upper', 5, 38), [10, 10]);
  assert.deepEqual(moveMinutesHandle([10, 30], 'lower', -20, 38), [0, 30]);
  assert.deepEqual(moveMinutesHandle([10, 30], 'upper', 90, 38), [10, 38]);
  assert.deepEqual(moveMinutesHandle([10, 30], 'upper', 31.456, 38), [10, 31.5]);
  assert.deepEqual(moveMinutesHandle([10, 30], 'upper', NaN, 38), [10, 30]);
});

test('minutes filtering includes both selected boundaries and works with a zero-minute game', () => {
  const games = NBA_DEMO_PROFILES[0].games.slice(0, 4).map((game, index) => ({ ...game, minutes: [0, 20, 30, 40.5][index] }));
  assert.deepEqual(researchGames(games, 4, [20, 30]).map(game => game.game), [2, 3]);
  assert.deepEqual(researchGames(games, 4, [20, 30], 'home').map(game => game.game), [2]);
  assert.deepEqual(researchGames(games, 4, [0, 0]).map(game => game.game), [1]);
  assert.deepEqual(researchGames(games, 4, [40.5, 40.5]).map(game => game.game), [4]);
});

test('invalid minutes stay out of filtered research results', () => {
  const source = NBA_DEMO_PROFILES[0].games[0];
  const games = [0, NaN, Infinity, -1].map((minutes, index) => ({ ...source, game: index + 1, minutes }));
  assert.deepEqual(researchGames(games, 4).map(game => game.game), [1]);
});

test('both minute handles expose keyboard-accessible ranges and their effective bounds', () => {
  const html = render({ value: [10, 30], maximum: 38, onChange() {} });
  assert.equal((html.match(/type="range"/g) ?? []).length, 2);
  assert.match(html, /aria-label="Minutes from" aria-valuemax="30"/);
  assert.match(html, /aria-label="Minutes to" aria-valuemin="10"/);
  assert.equal((html.match(/min="0" max="38"/g) ?? []).length, 2);
  assert.equal((html.match(/step="0.5"/g) ?? []).length, 2);
  assert.match(html, /10 – 30/);
  assert.match(html, /38 max/);
  const half = render({ value: [10.5, 30.5], maximum: 38.5, onChange() {} });
  assert.match(half, /10.5 – 30.5/);
  assert.match(half, /38.5 max/);
  assert.doesNotMatch(html, /Minimum minutes|disabled/);
});

test('an unavailable player log disables both handles instead of showing an invented season limit', () => {
  const html = render({ value: [0, 0], maximum: 0, onChange() {} });
  assert.equal((html.match(/disabled=""/g) ?? []).length, 2);
  assert.match(html, /No minutes recorded/);
});
