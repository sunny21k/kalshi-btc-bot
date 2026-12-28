import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const lib = await loadModule('../../src/lib/liveRoom.ts');
const { LiveRoomView } = await loadModule('../../src/components/live/LiveRoom.tsx');
const { DashboardHeader } = await loadModule('../../src/components/layout/DashboardHeader.tsx');
const { readAppLocation } = await loadModule('../../src/lib/navigation.ts');
const { fetchLiveRoom } = await loadModule('../../src/api/dashboard.ts');
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const start = Date.parse('2026-12-13T20:45:00Z');
const sample = (time, price) => ({ time, btcPrice: price, yesBid: .8, yesAsk: .82, noBid: .18, noAsk: .2, ticker: 'TEST', source: 'room' });
const trade = (id, mode, extra = {}) => ({ botId: mode === 'live' ? 'btc15_dual_live' : 'btc15_dual_paper', mode, row: {
  trade_id: id, ticker: 'TEST', timestamp: new Date(start + 60000).toISOString(), side: 'YES', entry_price: '.8', cost: '8', contracts: '10', ...extra,
} });
function fixture() {
  return { generatedAt: start + 120000, state: 'live', pollSeconds: 2, market: { ticker: 'TEST', title: 'Bitcoin · 15 minutes', openAt: start, closeAt: start + 900000, targetPrice: 82000 },
    btc: { price: 82060, at: start + 120000, ageSeconds: 0 }, book: { at: start + 120000, ageSeconds: 0, yesBid: .83, yesAsk: .84, noBid: .16, noAsk: .17, spread: .01,
      yesBids: [{ price: .83, quantity: 10 }], yesAsks: [{ price: .84, quantity: 12 }], noBids: [{ price: .16, quantity: 12 }], noAsks: [{ price: .17, quantity: 10 }] },
    points: [sample(start, 81990), sample(start + 60000, 82060)], seedSource: null, bots: [], errors: {}, trades: [],
  };
}

test('Live is a normal page beside Bots, with an active state and no hash', () => {
  assert.deepEqual(readAppLocation('/live'), { page: 'live', section: 'overview' });
  assert.deepEqual(readAppLocation('/live/'), { page: 'live', section: 'overview' });
  const html = render(DashboardHeader, { activePage: 'live', theme: 'dark' });
  assert.match(html, /aria-current="page" href="\/trading\/live">Live market/);
  assert.ok(html.indexOf('>Bots</a>') < html.indexOf('>Live market</a>'));
  assert.doesNotMatch(html, /href="#/);
});

test('candles do not bridge empty periods or reveal samples beyond now', () => {
  const candles = lib.roomCandles([sample(start, 100), sample(start + 4000, 101), sample(start + 60000, 200), sample(start + 900000, 999)], 5, start, start + 900000, start + 70000);
  assert.equal(candles.length, 2);
  assert.deepEqual([candles[0].open, candles[0].high, candles[0].close], [100, 101, 101]);
  assert.equal(candles[1].time - candles[0].time, 60000);
  assert.ok(candles.every(candle => candle.high < 999));
});

test('contract paths use quote receipt times, break across gaps, and exclude future quotes', () => {
  const points = [sample(start, 100), { ...sample(start + 1000, 101), quoteAt: start + 2000 }, sample(start + 40000, 102), sample(start + 60000, 103)];
  const path = lib.roomQuotePath(points, 'yesAsk', start + 50000, time => (time - start) / 1000, value => value);
  assert.match(path, /L2.00/);
  assert.match(path, /M40.00/);
  assert.doesNotMatch(path, /60.00/);
});

test('open positions exclude rejected, unfilled, stopped and closed scalp trades', () => {
  const trades = [trade('filled', 'live', { fill_status: 'FILLED', filled_count: '10' }), trade('partial', 'live', { fill_status: 'PARTIAL', filled_count: '3' }),
    trade('none', 'live', { fill_status: 'UNFILLED', filled_count: '0' }), trade('unknown', 'live', { fill_status: 'UNKNOWN', filled_count: '' }),
    trade('paper', 'paper'), trade('stopped', 'paper', { status: 'CLOSED' }), trade('scalp', 'paper', { event: 'OPEN' }), trade('scalp', 'paper', { event: 'CLOSE' })];
  assert.deepEqual(lib.roomOpenPositions(trades).map(item => item.row.trade_id), ['filled', 'partial', 'paper']);
});

test('quoted live P/L uses actual filled quantity, fill cost and recorded fees, and stays unknown when stale or incomplete', () => {
  const data = fixture();
  const item = trade('filled', 'live', { filled_count: '3', fill_cost: '2.40', fees_paid: '.03' });
  assert.ok(Math.abs(lib.quotedPositionProfit(item, data, data.generatedAt) - .06) < 1e-9);
  assert.equal(lib.quotedPositionProfit(trade('pending', 'live', { filled_count: '3', fill_cost: '2.40', fees_paid: '' }), data, data.generatedAt), null);
  assert.equal(lib.quotedPositionProfit(item, data, data.generatedAt + 16000), null);
  assert.equal(lib.quotedPositionProfit(item, data, data.market.closeAt), null);
});

test('paper stop markers distinguish the original entry from the actual sale time', () => {
  const item = trade('stop', 'paper', { status: 'CLOSED', closed_at: new Date(start + 90000).toISOString(), exit_price: '.67', entry_btc_price: '82040' });
  const markers = lib.roomTradeMarkers([item]);
  assert.equal(markers.length, 2);
  assert.equal(markers[0].exit, false);
  assert.equal(markers[0].time, start + 60000);
  assert.equal(markers[1].exit, true);
  assert.equal(markers[1].time, start + 90000);
  assert.equal(markers[1].contractPrice, .67);
  assert.equal(markers[1].btcPrice, null);
});

test('depth totals accumulate in best-price order and countdown stops at zero', () => {
  assert.deepEqual(lib.cumulativeDepth([{ price: .84, quantity: 3 }, { price: .85, quantity: 5 }]).map(level => level.total), [3, 8]);
  assert.equal(lib.roomCountdown(start + 900000, start + 839000), '01:01');
  assert.equal(lib.roomCountdown(start + 900000, start + 901000), '00:00');
});

test('the room renders market data and distinct order markers without invoking trading endpoints', context => {
  const request = context.mock.method(globalThis, 'fetch', () => { throw Error('Rendering must not send requests'); });
  const data = fixture();
  data.trades = [trade('filled', 'live', { fill_status: 'FILLED', filled_count: '10', submitted_count: '10' }), trade('unfilled', 'live', { fill_status: 'UNFILLED', filled_count: '0', submitted_count: '10' })];
  const html = render(LiveRoomView, { data, now: data.generatedAt });
  assert.match(html, /Live trading room/);
  assert.match(html, /Coinbase BTC-USD/);
  assert.match(html, /Order book/);
  assert.match(html, /Open positions/);
  assert.match(html, /Live order attempt/);
  assert.match(html, /not exact fill time/);
  assert.doesNotMatch(html, />Start<|>Buy<|>Sell<|<form/);
  assert.equal(request.mock.calls.length, 0);
});

test('disconnected and empty rooms show their actual state without invented prices or candles', () => {
  const html = render(LiveRoomView, { data: null, now: start, error: 'Server unavailable' });
  assert.match(html, /Market data delayed/);
  assert.match(html, /Server unavailable/);
  assert.match(html, /Loading BTC chart/);
  assert.match(html, /aria-busy="false"/);
  assert.doesNotMatch(html, /\$82,000/);
});

test('the room API is a cancellable GET with no request to start a bot', async context => {
  const calls = [];
  context.mock.method(globalThis, 'fetch', async (path, options = {}) => { calls.push({ path, options }); return new Response(JSON.stringify(fixture()), { headers: { 'Content-Type': 'application/json' } }); });
  const controller = new AbortController();
  await fetchLiveRoom(controller.signal);
  assert.equal(calls[0].path, '/api/live-room');
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[0].options.method, undefined);
});
