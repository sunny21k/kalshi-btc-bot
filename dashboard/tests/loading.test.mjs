import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { ReplaySkeleton, LiveRoomSkeleton } = await loadModule('../../src/components/loading/Skeleton.tsx');
const render = (component, props = {}) => renderToStaticMarkup(React.createElement(component, props));

test('replay loading has the candle chart, contract chart, timeline and six facts, without a calendar', () => {
  const html = render(ReplaySkeleton);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /BTC · sampled candles/);
  assert.match(html, /Contract bid \/ ask/);
  assert.match(html, /viewBox="0 0 650 270"/);
  assert.match(html, /viewBox="0 0 650 110"/);
  assert.equal((html.match(/<dt>/g) ?? []).length, 6);
  assert.doesNotMatch(html, /loading-calendar|loading-chart-grid|\$[0-9]|[0-9]+¢/);
});

test('the fetched replay loader can reuse the real window control without duplicating it', () => {
  assert.match(render(ReplaySkeleton), /Window/);
  assert.doesNotMatch(render(ReplaySkeleton, { showWindowControl: false }), /replay-window-row/);
});

test('live loading mirrors the quote strip, chart, depth, bots and orders workspace', () => {
  const html = render(LiveRoomSkeleton);
  for (const label of ['BTC / USD', 'Target', 'BTC vs target', 'YES ask', 'NO ask', 'Closes in', 'Order book', 'Bot activity', 'Orders &amp; trades']) assert.ok(html.includes(label), label);
  for (const name of ['room-main-chart', 'room-depth room-panel', 'room-bots room-panel', 'room-orders room-panel']) assert.ok(html.includes(name), name);
  assert.doesNotMatch(html, /loading-calendar|loading-stat-row|\$[0-9]/);
});

test('connection failures keep the live layout and pause loading animation', () => {
  const html = render(LiveRoomSkeleton, { error: 'Connection interrupted' });
  assert.match(html, /data-stalled="true"/);
  assert.match(html, /aria-busy="false"/);
  assert.match(html, /role="alert">Connection interrupted/);
  assert.match(html, /room-workspace-grid/);
});
