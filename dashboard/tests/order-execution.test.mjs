import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';
import { dashboardFixture } from './helpers/fixtures.mjs';

const { executionEvidence } = await loadModule('../../src/lib/orderExecution.ts');
const { unfilledExplanation } = await loadModule('../../src/lib/orderExecution.ts');
const { OrderExecution } = await loadModule('../../src/components/trades/OrderExecution.tsx');
const { BotWorkspace } = await loadModule('../../src/components/bots/BotWorkspace.tsx');
const { EntryRuleEditor } = await loadModule('../../src/components/bots/EntryRuleEditor.tsx');
const { newRule } = await loadModule('../../src/lib/botSettings.ts');
const { emptyTrade } = await loadModule('../../src/lib/dashboard.ts');
const render = (Component, props) => renderToStaticMarkup(React.createElement(Component, props));

test('unfilled orders get a prominent explanation with exact fractional-cent limit and actual zero fills', () => {
  const row = { fill_status: 'UNFILLED', side: 'NO', filled_count: '0', submitted_count: '11', entry_price: '.9080', response: '{"order":{"fill_count":0,"remaining_count":11}}' };
  const html = render(OrderExecution, { row });
  assert.match(html, /Why this order stayed unfilled/);
  assert.match(html, /90.80¢/);
  assert.match(html, /0 <span>\/ 11 filled/);
  assert.match(html, /does not establish whether/);
  assert.match(html, /remaining_count/);
  assert.match(html, /Not recorded/);
  assert.doesNotMatch(html, /Immediate or cancel/);
});

test('recorded liquidity is labeled as decision-time evidence, rather than a fill guarantee', () => {
  const row = { fill_status: 'UNFILLED', side: 'NO', filled_count: '0', submitted_count: '100', entry_price: '.89', order_price: '.11',
    entry_order_context: JSON.stringify({ timeInForce: 'immediate_or_cancel', bestAsk: .89, visibleContractsAtLimit: 30, bookAt: '2026-12-18T20:00:00Z' }) };
  const html = render(OrderExecution, { row });
  assert.match(html, /Immediate or cancel \(IOC\)/);
  assert.match(html, /89.00¢/);
  assert.doesNotMatch(html, /11.00¢/);
  assert.match(html, /30 contracts/);
  assert.match(html, /cannot prove which contracts remained available/);
});

test('partial and full fills have accurate progress while an unknown submission never becomes zero filled', () => {
  assert.equal(executionEvidence({ fill_status: 'PARTIAL', filled_count: '3', submitted_count: '10' }).progress, .3);
  assert.equal(executionEvidence({ fill_status: 'FILLED', filled_count: '10', submitted_count: '10' }).progress, 1);
  const unknown = executionEvidence({ fill_status: 'UNKNOWN', filled_count: '0', submitted_count: '10', error: 'timeout' });
  assert.equal(unknown.filled, null);
  assert.equal(unknown.progress, null);
  const html = render(OrderExecution, { row: { fill_status: 'UNKNOWN', submitted_count: '10', error: 'timeout' } });
  assert.match(html, /This order needs verification/);
  assert.doesNotMatch(html, /role="meter"/);
});

test('rejection messages stand out and damaged optional evidence cannot crash a popup', () => {
  const html = render(OrderExecution, { row: { fill_status: 'REJECTED', error: 'insufficient_balance', entry_order_context: '{bad', response: '[]' } });
  assert.match(html, /order-execution-error/);
  assert.match(html, /Order rejected: insufficient balance/);
  assert.match(html, /Exchange response details/);
});

test('exchange-provided cancellation reasons are retained without inventing one for older responses', () => {
  const evidence = executionEvidence({ fill_status: 'UNFILLED', response: JSON.stringify({ order: { cancel_reason: 'market_closed' } }) });
  assert.equal(evidence.responseReason, 'market_closed');
  assert.equal(executionEvidence({ fill_status: 'UNFILLED', response: '{}' }).responseReason, '');
});

test('a thin decision book is quantified without claiming that IOC requires the entire order to fill', () => {
  const row = { fill_status: 'UNFILLED', side: 'YES', filled_count: '0', submitted_count: '54', entry_price: '.91', entry_order_context: JSON.stringify({ bestAsk: .91, visibleContractsAtLimit: .01, timeInForce: 'immediate_or_cancel' }) };
  const evidence = executionEvidence(row), diagnosis = unfilledExplanation(evidence);
  assert.equal(diagnosis.confirmedCause, false);
  assert.equal(diagnosis.title, 'Very little was available at your price');
  assert.match(diagnosis.summary, /too few contracts listed/);
  assert.doesNotMatch(diagnosis.summary, /IOC|snapshot|53.99/);
  assert.match(diagnosis.details, /0.01 contracts/);
  assert.match(diagnosis.details, /shortfall of 53.99/);
  assert.match(diagnosis.details, /IOC allows partial fills/);
  assert.ok(Math.abs(evidence.sizeShortfall - 53.99) < 1e-8);
});

test('adequate earlier liquidity is distinguished from a confirmed execution cause', () => {
  const row = { fill_status: 'UNFILLED', side: 'YES', filled_count: '0', submitted_count: '54', entry_price: '.9120', timestamp: '2026-12-25T19:27:36.295Z', entry_order_context: JSON.stringify({ bestAsk: .912, visibleContractsAtLimit: 977.98, timeInForce: 'immediate_or_cancel', bookAt: '2026-12-25T19:27:36.274Z' }), response: JSON.stringify({ fill_count: '0.00', remaining_count: '0.00', ts_ms: Date.parse('2026-12-25T19:27:36.702Z') }) };
  const evidence = executionEvidence(row), diagnosis = unfilledExplanation(evidence), html = render(OrderExecution, { row });
  assert.equal(diagnosis.title, 'Enough was shown, but nothing was bought');
  assert.match(diagnosis.summary, /exchange did not say why/);
  assert.doesNotMatch(diagnosis.summary, /snapshot|IOC|428/);
  assert.equal(diagnosis.confirmedCause, false);
  assert.equal(evidence.bookToOrderMs, 21);
  assert.equal(evidence.bookToExchangeMs, 428);
  assert.equal(evidence.priceHeadroom, 0);
  assert.equal(evidence.sizeShortfall, 0);
  assert.match(html, /977.98 contracts/);
  assert.match(html, /54 contracts at a maximum of 91.20¢/);
  assert.match(html, /428 ms after snapshot/);
  assert.match(html, /Exchange cancellation reason: not returned/);
  assert.match(html, /18.11×/);
  assert.match(html, /not measured network latency/);
  assert.match(html, /<details class="order-technical-details"><summary>Numbers &amp; timing<\/summary>/);
  assert.doesNotMatch(html, /Order rejected: insufficient balance|insufficient liquidity/);
});

test('a price above the limit is described as a decision-time quote, never as an invented exchange rejection', () => {
  const evidence = executionEvidence({ fill_status: 'UNFILLED', side: 'NO', filled_count: '0', submitted_count: '10', entry_price: '.89', entry_order_context: JSON.stringify({ bestAsk: .91, visibleContractsAtLimit: 0 }) });
  const diagnosis = unfilledExplanation(evidence);
  assert.equal(diagnosis.title, 'The asking price was above your limit');
  assert.match(diagnosis.details, /2.00¢ above your limit/);
  assert.equal(diagnosis.confirmedCause, false);
  assert.equal(evidence.responseReason, '');
});

test('an explicit venue reason takes priority over the earlier snapshot', () => {
  const evidence = executionEvidence({ fill_status: 'UNFILLED', filled_count: '0', submitted_count: '1', entry_price: '.85', entry_order_context: JSON.stringify({ bestAsk: .85, visibleContractsAtLimit: 200 }), response: JSON.stringify({ order: { cancel_reason: 'market_closed' } }) });
  const diagnosis = unfilledExplanation(evidence);
  assert.equal(diagnosis.confirmedCause, true);
  assert.match(diagnosis.summary, /market closed/);
  assert.doesNotMatch(diagnosis.summary, /price moved/);
});

test('missing or inconsistent timestamps do not produce invented latency measurements', () => {
  const missing = executionEvidence({ fill_status: 'UNFILLED' });
  assert.equal(missing.bookToOrderMs, null);
  assert.equal(missing.bookToExchangeMs, null);
  const reversed = executionEvidence({ timestamp: '2026-12-25T19:27:35Z', entry_order_context: '{"bookAt":"2026-12-25T19:27:36Z"}', response: '{"ts_ms":1}' });
  assert.equal(reversed.bookToOrderMs, null);
  assert.equal(reversed.bookToExchangeMs, null);
});

test('the new NO-only live workspace starts with independent zeroed stats and NO-only rule choices', () => {
  const data = dashboardFixture();
  data.noLive = { ...emptyTrade, recent: [] };
  data.paper.profitLoss = '682.1100';
  const html = render(BotWorkspace, { active: 'btc15_no_live', data, onAction() {} });
  assert.match(html, /15m NO Only/);
  assert.match(html, /Real money/);
  assert.doesNotMatch(html, /682.11/);
  const rule = newRule('btc15_no_live', 'test-no-rule');
  assert.equal(rule.side, 'NO');
  const editor = render(EntryRuleEditor, { botId: 'btc15_no_live', rule, index: 0, total: 1, onChange() {}, onRemove() {}, onMove() {} });
  assert.match(editor, /NO only/);
  assert.doesNotMatch(editor, /YES only|YES or NO/);
});
