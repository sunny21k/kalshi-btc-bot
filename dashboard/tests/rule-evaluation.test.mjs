import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadModule } from './helpers/load-module.mjs';
import { botPreferences, dashboardFixture } from './helpers/fixtures.mjs';

const { ruleObservation, ruleVerdict, sameEntryRules } = await loadModule('../../src/lib/ruleEvaluation.ts');
const { draftEntryRules, settingsDraft } = await loadModule('../../src/lib/botSettings.ts');
const { RuleMonitor } = await loadModule('../../src/components/bots/RuleMonitor.tsx');
const { BotSettings } = await loadModule('../../src/components/bots/BotSettings.tsx');
const now = Date.now();
const rules = botPreferences('btc15_dual_live').entryRules;
const runtime = () => ({ processAlive: true, state: 'healthy', staleAfterSeconds: 45, market: { ticker: 'T' },
  settings: { entryRules: structuredClone(rules), entryChecks: structuredClone(botPreferences('btc15_dual_live').entryChecks), pollSeconds: 5 },
  ruleEvaluation: { at: new Date(now).toISOString(), ticker: 'T', rules: structuredClone(rules), checks: [],
    selectedRuleId: rules[0].id, decision: 'WAIT', reason: 'NO ask outside allowed price band', rows: [
      { ruleId: rules[0].id, selected: true, matched: true, checks: [
        { key: 'time', label: 'Time remaining', state: 'pass', actual: '4.5 min', expected: 'At most 5 min' },
        { key: 'price', label: 'Entry price', state: 'fail', actual: '98c', expected: '80c to 92c' },
      ] },
      { ruleId: rules[1].id, selected: false, matched: true, checks: [] },
    ] },
});
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));

test('changed values and priority invalidate the entire draft observation', () => {
  const current = runtime();
  assert.equal(ruleObservation(current, rules, now).state, 'live');
  const draft = settingsDraft(botPreferences('btc15_dual_live'));
  assert.equal(ruleObservation(current, draftEntryRules(draft), now).state, 'live');
  draft.rules[0].maxMinutesLeft = '3';
  const observed = ruleObservation(current, draftEntryRules(draft), now);
  assert.equal(observed.state, 'changed');
  assert.equal(observed.evaluation, undefined);
  assert.equal(ruleObservation(current, [...rules].reverse(), now).state, 'changed');
  assert.equal(ruleObservation(current, [...rules, { ...rules[0], id: 'added' }], now).state, 'changed');
  draft.rules[0].maxMinutesLeft = '';
  assert.equal(sameEntryRules(draftEntryRules(draft), rules), false);
});

test('stopped, stale, errored and old observations are historical instead of live', () => {
  for (const update of [{ processAlive: false }, { state: 'stale' }, { state: 'degraded' },
    { ruleEvaluation: { ...runtime().ruleEvaluation, at: new Date(now - 46000).toISOString() } }]) {
    assert.equal(ruleObservation({ ...runtime(), ...update }, rules, now).state, 'historical');
  }
  assert.equal(ruleObservation(undefined, rules, now).state, 'missing');
  assert.equal(ruleObservation({ ...runtime(), market: { ticker: 'NEXT' } }, rules, now).state, 'missing');
  for (const update of [{ rows: [null] }, { checks: [{}] }, { decision: null }]) {
    assert.equal(ruleObservation({ ...runtime(), ruleEvaluation: { ...runtime().ruleEvaluation, ...update } }, rules, now).state, 'missing');
  }
});

test('blocked selected rules and lower-priority rules have different verdicts', () => {
  const observation = ruleObservation(runtime(), rules, now);
  assert.equal(ruleVerdict(rules[0], observation).label, 'Blocked');
  assert.equal(ruleVerdict(rules[1], observation).label, 'Lower priority');
  assert.equal(ruleVerdict({ ...rules[0], enabled: false }, observation).label, 'Disabled');
  observation.evaluation.decision = 'BUY NO';
  observation.evaluation.rows[0].checks[1].state = 'pass';
  assert.equal(ruleVerdict(rules[0], observation).label, 'Checks passed');
  observation.evaluation.checks.push({ key: 'spread', label: 'Spread', state: 'unknown', actual: 'Not reported', expected: 'At most 3c' });
  assert.equal(ruleVerdict(rules[0], observation).label, 'Incomplete observations');
});

test('monitor is read-only and keeps active rules separate from saved edits', context => {
  const fetch = context.mock.method(globalThis, 'fetch', () => { throw new Error('Rendering rules cannot submit anything'); });
  const bot = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_live');
  const html = render(RuleMonitor, { bot: { ...bot, runtime: runtime() } });
  assert.match(html, /Entry rule conditions/);
  assert.match(html, /Blocked/);
  assert.match(html, /Lower priority/);
  assert.match(html, /Observed 98c/);
  assert.match(html, /Edit rules/);
  assert.match(html, /Not evaluated/);
  bot.settings.entryRules[0].maxMinutesLeft = '2';
  const pending = render(RuleMonitor, { bot: { ...bot, runtime: runtime() } });
  assert.match(pending, /Saved changes pending/);
  assert.match(pending, /5 min max/);
  assert.equal(fetch.mock.calls.length, 0);
});

test('visual settings builder retains numeric controls, ordering and accessible status descriptions', () => {
  const bot = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_live');
  const html = render(BotSettings, { bot: { ...bot, runtime: runtime() }, onClose() {} });
  assert.match(html, />WHEN</);
  assert.match(html, />AND</);
  assert.match(html, />BUY</);
  assert.match(html, />AT</);
  assert.match(html, /Observed 98c/);
  assert.match(html, /Move rule 1 down/);
  assert.match(html, /Remove rule 1/);
  assert.match(html, /Save settings/);
  const missing = render(RuleMonitor, { bot });
  assert.match(missing, /No rule observations/);
  assert.doesNotMatch(missing, /rule-check-pass/);
});

test('monitor displays the reported effective price band when the running bot has an override', () => {
  const bot = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_live');
  const current = runtime();
  current.ruleEvaluation.rules = current.ruleEvaluation.rules.map(rule => ({ ...rule, priceRange: { min: '.90', max: '.95' } }));
  const html = render(RuleMonitor, { bot: { ...bot, runtime: current } });
  assert.match(html, /90–95¢/);
  assert.match(html, /Saved changes pending/);
});
