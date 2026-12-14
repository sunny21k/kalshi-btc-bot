import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';

const { explainDecision, tradeEntryExplanation, orderExplanation } = await loadModule('../../src/lib/decisionReasons.ts');
const { DecisionMarketTable, DecisionExplorer } = await loadModule('../../src/components/trades/DecisionExplorer.tsx');
const { TradeDetails } = await loadModule('../../src/components/trades/TradeDetails.tsx');
const api = await loadModule('../../src/api/dashboard.ts');
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const evaluation = {
  reason: 'Strong entry: NO ask outside allowed price band', selectedRuleId: 'strong',
  rules: [{ id: 'strong', name: 'Strong entry' }, { id: 'other', name: 'Other rule' }],
  checks: [{ key: 'spread', label: 'Spread', state: 'pass', actual: '1c', expected: 'At most 3c' }],
  rows: [{ ruleId: 'strong', selected: true, checks: [{ key: 'price', label: 'Entry price', state: 'fail', actual: '98c', expected: '80c to 92c' }] },
    { ruleId: 'other', selected: false, checks: [{ key: 'side', label: 'Side', state: 'fail', actual: 'NO', expected: 'YES' }] }],
};

test('blocker explanations include recorded actual and required values for the selected rule', () => {
  const reason = explainDecision({ decision: 'WAIT', reason: evaluation.reason, rule_evaluation: evaluation });
  assert.equal(reason.title, 'Entry price outside the allowed range');
  assert.equal(reason.summary, 'Entry price: observed 98c; required 80c to 92c.');
  assert.equal(reason.facts.length, 2);
  assert.equal(reason.facts[1].rule, 'Strong entry');
});

test('no-match explanations compare every candidate but do not borrow a previous evaluation for an override', () => {
  const reason = 'No entry rule matches the time, BTC distance, and side';
  const comparison = explainDecision({ decision: 'WAIT', reason, rule_evaluation: { ...evaluation, selectedRuleId: null, reason } });
  assert.equal(comparison.title, 'No rule qualifies');
  assert.equal(comparison.facts.length, 3);
  const duplicate = explainDecision({ decision: 'WAIT', reason: 'Already traded this market; waiting for the next 15-minute market', rule_evaluation: evaluation });
  assert.equal(duplicate.title, 'Market already used');
  assert.deepEqual(duplicate.facts, []);
});

test('older entries without evidence never claim the current rules passed', () => {
  const reason = tradeEntryExplanation({ side: 'NO', strategy_name: 'strong_5m_50' });
  assert.equal(reason.title, 'Entry reason not saved');
  assert.match(reason.summary, /Current settings cannot establish/);
  assert.deepEqual(reason.facts, []);
});

test('damaged optional historical comparisons cannot crash the reason view', () => {
  const reason = explainDecision({ decision: 'WAIT', reason: 'old wait', rule_evaluation: { reason: 'old wait', rows: 'invalid', rules: null, checks: [null, { actual: '1', expected: '2', label: {} }] } });
  assert.deepEqual(reason.facts, []);
  assert.equal(reason.raw, 'old wait');
});

test('zero fills explain limit execution without inventing the precise liquidity failure', () => {
  const reason = orderExplanation({ fill_status: 'UNFILLED', filled_count: '0', submitted_count: '123' });
  assert.equal(reason.title, 'No contracts filled at the limit price');
  assert.match(reason.summary, /does not establish whether/);
  assert.doesNotMatch(reason.summary, /price moved too fast/);
});

test('rejected and unverified submissions are distinct even when a timeout error exists', () => {
  assert.match(orderExplanation({ fill_status: 'REJECTED', error: 'insufficient_balance' }).title, /insufficient balance/);
  assert.equal(orderExplanation({ status: 'SUBMISSION_UNKNOWN', error: 'timeout' }).title, 'Order execution is unverified');
  assert.match(orderExplanation({ fill_status: 'PARTIAL', filled_count: '3', submitted_count: '10' }).summary, /3 of 10/);
});

test('the explorer offers bot, entry, outcome and reason filters without trading controls', context => {
  const request = context.mock.method(globalThis, 'fetch', () => { throw Error('Static render must not call an API'); });
  const html = render(DecisionExplorer, {});
  assert.match(html, /Decision filters/);
  assert.match(html, /Search market or recorded reason/);
  assert.match(html, /Older paper · bot unknown/);
  assert.match(html, /no hypothetical profit is counted/);
  assert.doesNotMatch(html, />Start<|>Stop</);
  assert.equal(request.mock.calls.length, 0);
});

test('market rows distinguish an observed entry from a verified trade and have keyboard controls', () => {
  const row = { botId: 'btc15_dual_paper', ticker: 'KXBTC15M-TEST', lastAt: 1797192000, observationCount: 40,
    source: 'recorded', state: 'signal', result: '', sample: { decision: 'BUY NO', reason: 'Strong rule passed', side: 'NO' }, tradeCount: 0 };
  const html = render(DecisionMarketTable, { rows: [row], onSelect() {} });
  assert.match(html, /Entry observed · ledger unavailable/);
  assert.match(html, /Not recorded/);
  assert.match(html, /40 recorded checks/);
  assert.match(html, /aria-label="View KXBTC15M-TEST decisions/);
});

test('trade detail shows separate entry evidence and execution outcome', () => {
  const row = { side: 'NO', fill_status: 'UNFILLED', filled_count: '0', submitted_count: '10', entry_price: '.98',
    entry_reason: evaluation.reason, entry_rule_evaluation: JSON.stringify(evaluation) };
  const html = render(TradeDetails, { row, live: true, onClose() {} });
  assert.match(html, /Order execution/);
  assert.match(html, /No contracts filled at the limit price/);
  assert.match(html, /Why the bot requested an entry/);
  assert.match(html, /Observed: 98c/);
  assert.match(html, /Required: 80c to 92c/);
});

test('decision browsing uses GET and settlement checking cannot invoke bot or order endpoints', async context => {
  const calls = [];
  context.mock.method(globalThis, 'fetch', async (path, options = {}) => {
    calls.push({ path, options });
    return new Response(JSON.stringify({ ready: true, rows: [], running: false }), { headers: { 'Content-Type': 'application/json' } });
  });
  await api.fetchDecisions(new URLSearchParams({ botId: 'btc15_dual_paper', status: 'skipped' }));
  await api.fetchDecisionDetail('btc15_dual_paper', 'KXBTC15M-TEST');
  await api.checkDecisionSettlement('btc15_dual_paper', 'KXBTC15M-TEST');
  assert.match(calls[0].path, /^\/api\/decisions\?/);
  assert.equal(calls[0].options.method, undefined);
  assert.equal(calls[1].options.method, undefined);
  assert.equal(calls[2].path, '/api/decisions/settlement');
  assert.equal(calls[2].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[2].options.body), { botId: 'btc15_dual_paper', ticker: 'KXBTC15M-TEST' });
  assert.ok(calls.every(call => !/bots|orders|results\/refresh/.test(call.path)));
});
