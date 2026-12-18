import type { RuleEvaluation, RuleCheck } from '../types/bots';
import type { TradeRow } from '../types/trades';
import { executionEvidence } from './orderExecution';

export type DecisionExplanation = { title: string; summary: string; facts: Array<RuleCheck & { rule?: string }>; raw: string };
export type DecisionSample = {
  timestamp?: string; decision?: string; reason?: string; side?: string; strategy_name?: string;
  seconds_remaining?: string | number | null; price_difference?: string | number | null;
  yes_ask?: string | number | null; no_ask?: string | number | null; spread?: string | number | null;
  rule_evaluation?: RuleEvaluation | null;
};

function objectValue(value?: string): Record<string, unknown> | null {
  try { const parsed = JSON.parse(value || ''); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null; }
  catch { return null; }
}

const checkTitles: Record<string, string> = {
  price: 'Entry price outside the allowed range', time: 'Too early for this rule', distance: 'BTC too close to the target',
  side: 'Side does not match this rule', confirmations: 'Waiting for consecutive confirmations', momentum: 'BTC momentum does not support the entry',
  direction: 'Required BTC direction not confirmed', cutoff: 'Too little time remaining', spread: 'Bid/ask spread too wide',
  chase: 'Contract price increased too quickly', reversal: 'BTC reversal exceeded the limit', quote: 'Entry quote unavailable',
  target: 'Target price unavailable', countdown: 'Market countdown unavailable',
};

export function explainDecision(sample: DecisionSample): DecisionExplanation {
  const raw = sample.reason || '';
  const action = sample.decision || '';
  // A runner can override the evaluator (duplicates, errors, side restrictions).
  // Never use a previous passing evaluation to explain that override.
  const evaluation = sample.rule_evaluation?.reason === raw ? sample.rule_evaluation : null;
  const validChecks = (checks?: RuleCheck[]) => (Array.isArray(checks) ? checks : []).filter(check => check && typeof check.actual === 'string' && typeof check.expected === 'string' && typeof check.label === 'string' && typeof check.key === 'string' && ['pass', 'fail', 'unknown', 'skip'].includes(check.state));
  const rows = (Array.isArray(evaluation?.rows) ? evaluation.rows : []).filter(row => row && typeof row.ruleId === 'string');
  const rules = Array.isArray(evaluation?.rules) ? evaluation.rules : [];
  const selectedId = evaluation?.selectedRuleId;
  const facts = evaluation ? [...validChecks(evaluation.checks), ...rows.filter(row => !selectedId || row.ruleId === selectedId).flatMap(row =>
    validChecks(row.checks).map(check => ({ ...check, rule: rules.find(rule => rule && rule.id === row.ruleId)?.name })))] : [];
  const result = (title: string, summary: string) => ({ title, summary, facts, raw });
  if (/already.*(market|entered)|one entry per market|one second live entry/i.test(raw)) return result('Market already used', 'An entry or order attempt was already recorded for this market. The bot waits for the next 15-minute period.');
  if (/stop loss recorded/i.test(raw)) return result('Waiting after a stop loss', 'The paper position was sold after its stop threshold was reached. No new entry is allowed in this market.');
  if (/no enabled entry rules/i.test(raw)) return result('All entry rules are disabled', 'Enable at least one rule in this bot’s settings to allow entries.');
  if (/no (entry rule|scalp entry filter) matches/i.test(raw)) return result('No rule qualifies', facts.length ? 'The recorded time, BTC distance, or side failed every enabled rule. The comparisons below show which conditions failed.' : 'No enabled rule matched the observed time remaining, BTC distance, and side. Individual comparisons were not saved for this older observation.');
  if (!raw) return result('Entry reason not saved', 'This older record has no saved entry explanation. Current settings cannot establish its original decision.');
  if (evaluation && /^(BUY YES|BUY NO|WAIT)$/.test(action)) {
    const selected = rows.find(row => row.selected);
    const failed = [...validChecks(evaluation.checks), ...validChecks(selected?.checks)].find(check => check.state === 'fail');
    if (failed) return result(checkTitles[failed.key] || `${failed.label} failed`, `${failed.label}: observed ${failed.actual}; required ${failed.expected}.`);
  }
  if (/^BUY (YES|NO)$/.test(action)) return result('Entry conditions passed', `${sample.side || action.slice(4)} entry signal qualified${sample.strategy_name ? ` under ${sample.strategy_name}` : ''}. A signal alone does not confirm a fill.`);
  if (action === 'RECORDED' || action === 'OPEN') return result('Paper entry recorded', raw || 'A simulated position was recorded.');
  if (action === 'SUBMITTED') return result('Live order attempted', 'An order attempt was logged. Its fill or rejection is shown separately in the order history.');
  if (action === 'HOLD') return result('Position remains open', raw || 'The bot is monitoring its exit conditions.');
  if (action === 'CLOSED' || action === 'SELL') {
    if (/stop loss/i.test(raw)) return result('Stop-loss exit', 'The observed sell bid reached the position’s loss threshold. Price gaps can make the realized loss larger than that threshold.');
    if (/trailing/i.test(raw)) return result('Trailing-profit exit', 'Position profit fell from its recorded peak by the configured giveback amount.');
    if (/shrinking/i.test(raw)) return result('Candle momentum weakened', 'The candle bodies became smaller and triggered the configured exit condition.');
    return result('Position closed', raw || 'The recorded exit condition was reached.');
  }
  const labels: Array<[RegExp, string, string]> = [
    [/price band|outside allowed|entry price/i, 'Entry price outside the allowed range', 'The quoted contract price did not satisfy the configured entry band.'],
    [/confirmation|confirmed for.*polls/i, 'Waiting for consecutive confirmations', 'The BTC distance condition had not held for enough consecutive polls.'],
    [/momentum|matching BTC moves|consecutive BTC moves/i, 'BTC direction not confirmed', 'Recent BTC movement did not satisfy the direction check for the proposed side.'],
    [/reversal/i, 'BTC reversal exceeded the limit', 'The observed BTC reversal was larger than the configured allowance.'],
    [/spread/i, 'Bid/ask spread too wide', 'The quoted bid/ask gap exceeded the entry limit.'],
    [/ask moved up/i, 'Contract price increased too quickly', 'The ask increased more than the chase limit between observations.'],
    [/daily.*(cap|limit)/i, 'Daily order limit reached', 'The shared live order-attempt limit blocked another submission.'],
    [/insufficient.*balance|insufficient.*fund/i, 'Insufficient available trading balance', 'The exchange reported insufficient available funds for this order.'],
    [/budget|cannot buy.*contract/i, 'Entry size or budget blocked the order', 'The requested entry could not satisfy the configured budget or whole-contract sizing requirement.'],
    [/cooldown/i, 'Waiting for the entry cooldown', 'The cooldown after the previous exit had not finished.'],
    [/final.*(seconds|cutoff)/i, 'Too little time remaining', 'The market had entered the configured close cutoff.'],
    [/unavailable|missing/i, 'Required market data unavailable', 'A required price, target, quote, or countdown was missing.'],
    [/no candle|no.*momentum|candles/i, 'Candle entry not confirmed', 'The observed candles did not satisfy the scalp entry conditions.'],
    [/only/i, 'Side excluded by this bot', 'The entry side is outside this bot’s allowed sides.'],
  ];
  for (const [pattern, title, summary] of labels) if (pattern.test(raw)) return result(title, summary);
  return result(action === 'ERROR' ? 'Data or execution error' : raw ? 'Entry paused' : 'Entry reason not saved', raw || 'This older record has no saved entry explanation. Current settings cannot establish its original decision.');
}

export function tradeEntryExplanation(row: TradeRow): DecisionExplanation {
  const evaluation = objectValue(row.entry_rule_evaluation) as RuleEvaluation | null;
  return explainDecision({ decision: row.event ? row.event === 'OPEN' ? `BUY ${row.side}` : 'CLOSED' : `BUY ${row.side}`,
    reason: row.entry_reason || (row.event ? row.reason : '') || '', side: row.side,
    strategy_name: row.strategy_name, rule_evaluation: evaluation });
}

export function orderExplanation(row: TradeRow): DecisionExplanation {
  const evidence = executionEvidence(row);
  const status = evidence.status;
  const raw = row.error || row.sync_error || '';
  const result = (title: string, summary: string) => ({ title, summary, facts: [], raw });
  if (status === 'FILLED') return result('Order filled', `${row.filled_count || '?'} of ${row.submitted_count || row.contracts || '?'} requested contracts filled. Entry conditions and execution are separate checks.`);
  if (status === 'PARTIAL') return result('Order partially filled', `${row.filled_count || '?'} of ${row.submitted_count || row.contracts || '?'} requested contracts filled. The remaining quantity did not fill.`);
  if (status === 'UNFILLED') return result('No contracts filled at the limit price',
    `${evidence.tif === 'immediate_or_cancel' ? 'The immediate-or-cancel order matched zero contracts before its remainder was canceled.' : 'The recorded order filled zero contracts at its limit price.'} ${evidence.responseReason ? `Exchange reason: ${evidence.responseReason}` : 'The saved response does not establish whether the price moved or available size disappeared.'}`);
  if (status === 'REJECTED') {
    if (/insufficient.*(balance|fund)/i.test(raw)) return result('Order rejected: insufficient balance', 'The exchange reported insufficient available trading funds for this order.');
    if (/401|403|unauthorized|authentication/i.test(raw)) return result('Order rejected: access error', 'The exchange rejected the request’s authentication or permissions.');
    return result('Order rejected by the exchange', raw || 'The order was rejected. No detailed rejection message was saved.');
  }
  return result('Order execution is unverified', 'A submission was attempted, but the saved data does not confirm its fill status. Check or update results before assuming a position exists.');
}
