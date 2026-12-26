import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { createPressRepeater, pressRepeatTiming } = await loadModule('../../src/lib/pressRepeat.ts');
const { normalizeNumberRange, moveNumberRangeHandle } = await loadModule('../../src/lib/numberRange.ts');
const { NumberRangeSlider } = await loadModule('../../src/components/ui/NumberRangeSlider.tsx');
const { barMotion } = await loadModule('../../src/lib/chartMotion.ts');
const { NbaPlayerSummary } = await loadModule('../../src/components/sports/NbaPlayerSummary.tsx');

function fakeClock() {
  let now = 0, next = 0;
  const timers = new Map();
  return { now: () => now, schedule(callback, delay) { const id = ++next; timers.set(id, { at: now + delay, callback }); return id; }, cancel(id) { timers.delete(id); }, timers,
    advance(duration) { const end = now + duration; let due; while ((due = [...timers].sort((a, b) => a[1].at - b[1].at)[0]) && due[1].at <= end) { now = due[1].at; timers.delete(due[0]); due[1].callback(); } now = end; },
  };
}

test('held count controls start once, delay repetition, accelerate within a cap, and cancel fully', () => {
  const clock = fakeClock(), calls = [];
  const repeat = createPressRepeater(offset => { calls.push({ offset, at: clock.now() }); return true; }, clock);
  repeat.start(1);
  assert.equal(calls.length, 1);
  clock.advance(419); assert.equal(calls.length, 1);
  clock.advance(1); assert.equal(calls.length, 2);
  clock.advance(5000);
  assert.ok(calls.some(call => call.offset === 4));
  assert.ok(calls.every(call => call.offset >= 1 && call.offset <= 4));
  assert.deepEqual(pressRepeatTiming(100000), { delay: 140, amount: 4 });
  repeat.stop(); assert.equal(clock.timers.size, 0);
  const before = calls.length; clock.advance(10000); assert.equal(calls.length, before);
});

test('repeat direction changes replace old timers and range boundaries stop further callbacks', () => {
  const clock = fakeClock(); let value = 2;
  const repeat = createPressRepeater(offset => { const next = Math.max(1, Math.min(10, value + offset)); const changed = next !== value; value = next; return changed && value > 1 && value < 10; }, clock);
  repeat.start(-1); assert.equal(value, 1); assert.equal(clock.timers.size, 0);
  repeat.start(1); assert.equal(value, 2); assert.equal(clock.timers.size, 1);
  repeat.start(-1); assert.equal(value, 1); assert.equal(clock.timers.size, 0);
  clock.advance(5000); assert.equal(value, 1);
});

test('whole-attempt ranges clamp both handles, preserve order, and expose two accessible controls', () => {
  assert.deepEqual(normalizeNumberRange([8.4, 20.7], 30), [8, 21]);
  assert.deepEqual(moveNumberRangeHandle([8, 20], 'lower', 28, 30), [20, 20]);
  assert.deepEqual(moveNumberRangeHandle([8, 20], 'upper', 4, 30), [8, 8]);
  assert.deepEqual(moveNumberRangeHandle([8, 20], 'upper', 99, 30), [8, 30]);
  const html = renderToStaticMarkup(React.createElement(NumberRangeSlider, { value: [8, 20], maximum: 30, label: 'Field-goal attempts', unit: 'FGA', ariaUnit: 'attempts', onChange() {} }));
  assert.equal((html.match(/type="range"/g) ?? []).length, 2);
  assert.equal((html.match(/step="1"/g) ?? []).length, 2);
  assert.match(html, /Field-goal attempts from/); assert.match(html, /Field-goal attempts to/);
});

test('bar motion preserves the previous center, baseline and size before settling into the new geometry', () => {
  const old = { x: 100, y: 40, width: 20, height: 120 }, next = { x: 60, y: 80, width: 10, height: 80 };
  const motion = barMotion(old, next);
  assert.equal(next.x + next.width / 2 + motion.x, old.x + old.width / 2);
  assert.equal(next.y + next.height + motion.y, old.y + old.height);
  assert.equal(next.width * motion.scaleX, old.width);
  assert.equal(next.height * motion.scaleY, old.height);
  assert.equal(barMotion(next, next).changed, false);
});

test('the selected player header places the team logo with the team name under the player name', () => {
  const profile = { id: 'test', name: 'Test Player', role: 'G', initials: '', team: { id: '8', name: 'Detroit Pistons', code: 'DET', logo: 'https://a.espncdn.com/i/teamlogos/nba/500/det.png' } };
  const html = renderToStaticMarkup(React.createElement(NbaPlayerSummary, { profile, games: [], metric: 'points', line: null, side: 'over' }));
  assert.match(html, /alt="Detroit Pistons logo"/);
  assert.match(html, /class="nba-player-team-logo"/);
  assert.match(html, /class="nba-player-meta"/);
  assert.match(html, /<span>Detroit Pistons<\/span>/);
});
