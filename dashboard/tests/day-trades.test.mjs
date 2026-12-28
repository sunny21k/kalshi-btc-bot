import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { fetchDayTrades } = await loadModule('../../src/api/dashboard.ts');
const { DayTradesContent } = await loadModule('../../src/components/performance/DayTradesPanel.tsx');
const { PerformanceCalendar } = await loadModule('../../src/components/performance/PerformanceCalendar.tsx');
const { TradingLandingPage } = await loadModule('../../src/components/trading/TradingLandingPage.tsx');
const { App } = await loadModule('../../src/App.tsx');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));
const empty = { botId: 'btc15_no_live', date: '2026-12-24', timezone: 'America/New_York', kind: 'live', dateBasis: 'entry', total: 0, rows: [], summary: null, excluded: { invalidDate: 0, invalidProfitLoss: 0, duplicates: 0 } };

test('daily trade loading is an abortable GET scoped to a bot and date', async context => {
  const calls = [];
  context.mock.method(globalThis, 'fetch', async (url, options) => { calls.push({ url, options }); return new Response(JSON.stringify(empty), { status: 200 }); });
  const controller = new AbortController();
  const result = await fetchDayTrades('btc15_no_live', '2026-12-24', controller.signal);
  assert.equal(calls[0].url, '/api/trades/day?botId=btc15_no_live&date=2026-12-24');
  assert.equal(calls[0].options.signal, controller.signal);
  assert.equal(calls[0].options.method, undefined);
  assert.deepEqual(result.rows, []);
});

test('the day table includes the entire response beyond the recent-twenty window', () => {
  const rows = Array.from({ length: 35 }, (_, index) => ({ trade_id: `day-${index}`, timestamp: '2026-12-24T15:00:00Z', ticker: 'TEST', side: 'NO', entry_price: '.85', submitted_count: '1', filled_count: index % 2 ? '1' : '0', fill_status: index % 2 ? 'FILLED' : 'UNFILLED', profit_loss: index % 2 ? '.14' : '0', fees_paid: '.01', actual_result: index % 2 ? 'NO' : '' }));
  const html = render(DayTradesContent, { data: { ...empty, rows, total: 35, summary: { trades: 17, profitLoss: '2.38' } } });
  assert.match(html, /All orders for this day/);
  assert.match(html, /title="day-34"/);
  assert.match(html, /35 rows/);
  assert.match(html, /UNFILLED/);
  assert.match(html, /\+\$2.38/);
});

test('an empty day is labeled explicitly instead of showing old rows or a loading state', () => {
  const html = render(DayTradesContent, { data: empty });
  assert.match(html, /No orders recorded on this date/);
  assert.doesNotMatch(html, /day-34|aria-busy="true"/);
});

test('calendar dates with only pending or unfilled orders can open daily history while future dates stay disabled', () => {
  const data = { kind: 'live', today: '2026-12-24', days: [], pending: 1 };
  const html = render(PerformanceCalendar, { data, month: '2026-12', selectedDate: null, allowEmptyDays: true, onMonthChange() {}, onSelectDate() {}, onClearDate() {} });
  const today = html.match(/<button[^>]*aria-label="[^"]*December 24, 2026[^"]*"[^>]*>/)[0];
  const tomorrow = html.match(/<button[^>]*aria-label="[^"]*December 25, 2026[^"]*"[^>]*>/)[0];
  assert.doesNotMatch(today, /disabled/);
  assert.match(today, /View all trades for this day/);
  assert.match(tomorrow, /disabled/);
});

test('landing links lead to working product pages and illustrations do not claim actual returns', context => {
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw new Error('Landing should not contact an API'); });
  const html = render(TradingLandingPage);
  assert.match(html, /Review the trade/);
  assert.match(html, /href="\/trading\/bots"/);
  assert.match(html, /href="\/trading\/live"/);
  assert.match(html, /ILLUSTRATION · PAPER MODE/);
  assert.match(html, /not live market data/);
  assert.match(html, /SIMULATED EXAMPLE/);
  assert.match(html, /Interactive trading-interface example/);
  assert.match(html, /aria-label="Example order outcome"/);
  assert.doesNotMatch(html, /market-study\.png|paper candlestick study/);
  assert.doesNotMatch(html, /10,000|guaranteed profit|PropsMadness|<form/);
  assert.equal(fetch.mock.calls.length, 0);
});

test('the root page renders the landing without a bot-server connection', context => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const priorStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { location: { pathname: '/' } } });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: () => 'dark' } });
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw new Error('No landing requests'); });
  try {
    const html = render(App);
    assert.match(html, /Research the game/);
    assert.match(html, /href="\/sports"/);
    assert.match(html, /href="\/trading"/);
    assert.match(html, /<a(?=[^>]*href="\/")(?=[^>]*aria-current="page")[^>]*>Home<\/a>/);
    assert.doesNotMatch(html, /Loading bot dashboard|Waiting for the bot server/);
    assert.equal(fetch.mock.calls.length, 0);
  } finally {
    if (priorWindow) Object.defineProperty(globalThis, 'window', priorWindow); else delete globalThis.window;
    if (priorStorage) Object.defineProperty(globalThis, 'localStorage', priorStorage); else delete globalThis.localStorage;
  }
});
