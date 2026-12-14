import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';
import { botPreferences, dashboardFixture } from './helpers/fixtures.mjs';

const { settingsDraft, serializeSettings, draftEntryRules } = await loadModule('../../src/lib/botSettings.ts');
const { ruleObservation } = await loadModule('../../src/lib/ruleEvaluation.ts');
const { BotSettings } = await loadModule('../../src/components/bots/BotSettings.tsx');
const { BotControl } = await loadModule('../../src/components/bots/BotControl.tsx');
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test('polling and entry checks survive editing and save serialization without mutating their source', () => {
  const original = botPreferences('btc15_dual_live');
  const before = structuredClone(original);
  const draft = settingsDraft(original);
  draft.pollSeconds = '9';
  Object.assign(draft.entryChecks, { maxSpreadCents: '1.25', minSecondsRemaining: '45', confirmationPolls: '5',
    maxAskChaseCents: '2', maxReversalDollars: '12', requireMomentum: false });
  const settings = serializeSettings(draft, original);
  assert.equal(settings.pollSeconds, 9);
  assert.deepEqual(settings.entryChecks, { maxSpreadCents: '1.25', minSecondsRemaining: '45.00', confirmationPolls: 5,
    maxAskChaseCents: '2.00', maxReversalDollars: '12.00', requireMomentum: false });
  assert.deepEqual(original, before);
});

test('invalid thresholds and intervals fail before a request can be prepared', () => {
  const original = botPreferences('btc15_dual_live');
  for (const [key, value] of [['maxSpreadCents', '-1'], ['maxSpreadCents', '100.01'], ['minSecondsRemaining', '900'],
    ['confirmationPolls', '0'], ['confirmationPolls', '1.5'], ['maxAskChaseCents', 'NaN'], ['maxReversalDollars', '0']]) {
    const draft = settingsDraft(original);
    draft.entryChecks[key] = value;
    assert.throws(() => serializeSettings(draft, original));
  }
  for (const value of ['0', '61', '', '1.5']) {
    const draft = settingsDraft(original); draft.pollSeconds = value;
    assert.throws(() => serializeSettings(draft, original), /Poll interval/);
  }
});

test('scalp controls serialize whole-position exits, independent side selection and sizing', () => {
  const original = botPreferences('scalp_paper');
  const draft = settingsDraft(original);
  draft.scalpSettings.allowedSides.pop();
  assert.deepEqual(original.scalpSettings.allowedSides, ['YES', 'NO']);
  draft.scalpSettings.allowedSides = ['NO'];
  Object.assign(draft.scalpSettings, { contracts: '7', cooldownSeconds: '12.5', minSecondsRemaining: '60',
    stopLossDollars: '.20', trailingActivationDollars: '.15', trailingGivebackDollars: '.05' });
  const settings = serializeSettings(draft, original);
  assert.deepEqual(settings.scalpSettings, { contracts: 7, allowedSides: ['NO'], cooldownSeconds: '12.50',
    minSecondsRemaining: '60.00', stopLossDollars: '0.20', trailingActivationDollars: '0.15', trailingGivebackDollars: '0.05' });
  draft.scalpSettings.allowedSides = [];
  assert.throws(() => serializeSettings(draft, original), /scalp side/);
});

test('changed entry checks invalidate pass markers even when rule conditions have not changed', () => {
  const settings = botPreferences('btc15_dual_live');
  const now = Date.now();
  const runtime = { state: 'healthy', processAlive: true, market: { ticker: 'T' }, settings,
    ruleEvaluation: { at: new Date(now).toISOString(), ticker: 'T', rules: settings.entryRules, rows: [], checks: [], decision: 'WAIT', reason: '', selectedRuleId: null } };
  const draft = settingsDraft(settings);
  assert.equal(ruleObservation(runtime, draftEntryRules(draft), now, settings.entryChecks).state, 'live');
  const changed = { ...settings.entryChecks, confirmationPolls: 5 };
  const result = ruleObservation(runtime, draftEntryRules(draft), now, changed);
  assert.equal(result.state, 'changed');
  assert.equal(result.evaluation, undefined);
});

test('settings has named sections, accessible tabs and numeric entry-check controls', context => {
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw new Error('Rendering must be read-only'); });
  const bot = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_live');
  const html = render(BotSettings, { bot, onClose() {} });
  assert.match(html, /bot-settings-dialog/);
  assert.match(html, /role="tablist"/);
  assert.match(html, /aria-selected="true"[^>]*>.*?Trading/s);
  assert.match(html, /Maximum spread \(¢\)/);
  assert.match(html, /Confirmation polls/);
  assert.match(html, /Entry cutoff \(seconds left\)/);
  assert.match(html, /Maximum ask increase \(¢\)/);
  assert.match(html, /Require matching BTC momentum/);
  assert.match(html, /Restore defaults/);
  assert.match(html, /Save settings/);
  assert.equal(fetch.mock.calls.length, 0);
});

test('scalp settings opens its exits section and makes threshold units explicit', () => {
  const bot = dashboardFixture().bots.find(bot => bot.id === 'scalp_paper');
  const html = render(BotSettings, { bot, initialSection: 'checks', onClose() {} });
  assert.match(html, /Trailing activation \(\$\)/);
  assert.match(html, /Trailing giveback \(\$\)/);
  assert.match(html, /Total position/);
  assert.match(html, /Contracts per entry/);
  assert.match(html, /Allowed sides/);
  assert.doesNotMatch(html, /Maximum spread \(¢\)/);
});

test('settings and details are prominent actions alongside process controls', () => {
  const bot = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_paper');
  const html = render(BotControl, { bot, onAction() {} });
  const actions = html.slice(html.indexOf('bot-control-action'), html.indexOf('bot-saved-summary'));
  assert.match(actions, /Start/);
  assert.match(actions, /bot-settings-action/);
  assert.match(actions, /Bot Details/);
  assert.match(actions, /lucide-book-open/);
  assert.match(actions, /lucide-sliders-horizontal/);
});
