import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { dashboardFixture } from './helpers/fixtures.mjs';
import { loadModule } from './helpers/load-module.mjs';

const { createBotActions } = await loadModule('../../src/lib/botActions.ts');
const { StartBotDialog } = await loadModule('../../src/components/bots/StartBotDialog.tsx');
const { BotControl } = await loadModule('../../src/components/bots/BotControl.tsx');
function harness(context, transport) {
  const bots = dashboardFixture().bots;
  const requests = [];
  context.mock.method(globalThis, 'fetch', async (path, options) => {
    requests.push({ path, body: JSON.parse(options.body) });
    return transport ? transport() : new Response('{}', { status: 200 });
  });
  const load = context.mock.fn(async () => {});
  return { actions: createBotActions({ getBots: () => bots, load }), requests, load, bots };
}

test('opening and canceling the live review sends no command or refresh', async context => {
  const h = harness(context);
  await h.actions.botAction('btc15_no_live', 'start', '100.00', '0');
  const review = h.actions.getSnapshot().confirmation;
  assert.equal(review.budget, '100.00');
  assert.equal(review.dailyLimit, '0');
  const html = renderToStaticMarkup(React.createElement(StartBotDialog, { review, onConfirm() {}, onCancel() {} }));
  assert.match(html, /<dialog/);
  assert.match(html, /Start 15m NO Only/);
  assert.match(html, /\$100.00/);
  assert.match(html, /No daily cap/);
  assert.match(html, /before fees/);
  assert.match(html, /Start live bot/);
  h.actions.cancelStart();
  assert.equal(h.actions.getSnapshot().confirmation, null);
  await h.actions.confirmStart();
  assert.equal(h.requests.length, 0);
  assert.equal(h.load.mock.calls.length, 0);
});

test('invalid sizing and entry bounds fail before review or transport', async context => {
  const h = harness(context);
  for (const budget of ['', '0', '-1', 'NaN', 'Infinity', '1.001']) await h.actions.botAction('btc15_dual_live', 'start', budget, '30');
  for (const cap of ['-1', '1.5', 'NaN', '9007199254740992']) await h.actions.botAction('btc15_dual_live', 'start', '1', cap);
  for (const range of [{ min: '.91', max: '.75' }, { min: 'NaN', max: '.9' }]) await h.actions.botAction('btc15_dual_live', 'start', '1', '30', range);
  assert.equal(h.actions.getSnapshot().confirmation, null);
  assert.equal(h.requests.length, 0);
  assert.ok(h.actions.getSnapshot().error);
});

test('explicit confirmation submits the reviewed budget, cap, range and fingerprint exactly once', async context => {
  const h = harness(context);
  h.bots.find(bot => bot.id === 'btc15_dual_live').settingsFingerprint = 'reviewed-v1';
  const range = { min: '.7525', max: '.9' };
  await h.actions.botAction('btc15_dual_live', 'start', '100.00', '30', range);
  range.min = '.8';
  const html = renderToStaticMarkup(React.createElement(StartBotDialog, { review: h.actions.getSnapshot().confirmation, onConfirm() {}, onCancel() {} }));
  assert.match(html, /75.25–90¢/);
  assert.equal(h.requests.length, 0);
  await h.actions.confirmStart();
  await h.actions.confirmStart();
  assert.deepEqual(h.requests, [{ path: '/api/bots/start', body: { botId: 'btc15_dual_live', tradeBudget: '100.00', dailyLiveOrderLimit: '30', entryPriceRange: { min: '.7525', max: '.9' }, expectedSettingsFingerprint: 'reviewed-v1' } }]);
  assert.equal(h.load.mock.calls.length, 1);
});

test('paper starts and stop commands keep their direct behavior', async context => {
  const h = harness(context);
  await h.actions.botAction('btc15_dual_paper', 'start', '100.00');
  await h.actions.botAction('btc15_dual_live', 'stop');
  assert.equal(h.actions.getSnapshot().confirmation, null);
  assert.deepEqual(h.requests, [{ path: '/api/bots/start', body: { botId: 'btc15_dual_paper', tradeBudget: '100.00' } }, { path: '/api/bots/stop', body: { botId: 'btc15_dual_live' } }]);
});

test('a changed settings fingerprint invalidates the open review without starting', async context => {
  const h = harness(context);
  await h.actions.botAction('btc15_no_live', 'start', '100', '0');
  h.bots.find(bot => bot.id === 'btc15_no_live').settingsFingerprint = 'new-settings';
  await h.actions.confirmStart();
  assert.equal(h.requests.length, 0);
  assert.match(h.actions.getSnapshot().error, /Settings changed/);
});

test('double clicks cannot submit overlapping bot commands and pending controls describe the real request', async context => {
  let finish;
  const h = harness(context, () => new Promise(resolve => { finish = resolve; }));
  const request = h.actions.botAction('btc15_paper', 'start', '100');
  assert.deepEqual(h.actions.getSnapshot().pending, { botId: 'btc15_paper', action: 'start' });
  await h.actions.botAction('btc15_paper', 'start', '100');
  assert.equal(h.requests.length, 1);
  const html = renderToStaticMarkup(React.createElement(BotControl, { bot: h.bots[0], onAction() {}, pendingAction: h.actions.getSnapshot().pending }));
  assert.match(html, /Starting…/);
  assert.match(html, /aria-busy="true"/);
  assert.match(html, /checking its status/);
  h.bots[0].running = true;
  const afterPoll = renderToStaticMarkup(React.createElement(BotControl, { bot: h.bots[0], onAction() {}, pendingAction: h.actions.getSnapshot().pending }));
  assert.match(afterPoll, /Starting…/);
  assert.doesNotMatch(afterPoll, /Stopping…/);
  finish(new Response('{}', { status: 200 }));
  await request;
  assert.equal(h.actions.getSnapshot().pending, null);
});

test('rejected commands expose their error, clear pending state and are never retried', async context => {
  const h = harness(context, () => new Response('{"message":"Stop the other live bot first"}', { status: 409 }));
  await h.actions.botAction('btc15_no_live', 'start', '100', '0');
  await h.actions.confirmStart();
  assert.equal(h.requests.length, 1);
  assert.equal(h.load.mock.calls.length, 0);
  assert.match(h.actions.getSnapshot().error, /Stop the other live bot/);
  assert.equal(h.actions.getSnapshot().pending, null);
});

test('a failed refresh after an accepted command does not misreport a failed start or retry it', async context => {
  const h = harness(context);
  h.load.mock.mockImplementation(async () => { throw new Error('offline'); });
  await h.actions.botAction('btc15_paper', 'start', '100');
  assert.equal(h.requests.length, 1);
  assert.match(h.actions.getSnapshot().error, /Command accepted/);
});
