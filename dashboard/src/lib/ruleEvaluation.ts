import type { BotRuntime, EntryRule, RuleEvaluation, EntryChecks } from '../types/bots';

const numericKeys = ['maxMinutesLeft', 'minBtcDistance'] as const;
function sameNumber(left: unknown, right: unknown) {
  return typeof left === 'string' && typeof right === 'string' && left.trim() !== '' && right.trim() !== '' && Number.isFinite(Number(left)) && Number.isFinite(Number(right)) && Number(left) === Number(right);
}

export function sameEntryRules(left: EntryRule[], right: EntryRule[]): boolean {
  return left.length === right.length && left.every((rule, index) => {
    const other = right[index];
    return !!rule && !!other && rule.id === other.id && rule.enabled === other.enabled && rule.side === other.side
      && rule.requireDirection === other.requireDirection && numericKeys.every(key => sameNumber(rule[key], other[key]))
      && sameNumber(rule.priceRange?.min, other.priceRange?.min) && sameNumber(rule.priceRange?.max, other.priceRange?.max);
  });
}

export type RuleObservation = { state: 'live' | 'historical' | 'changed' | 'missing'; evaluation?: RuleEvaluation };

function validCheck(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const check = value as Record<string, unknown>;
  return ['key', 'label', 'actual', 'expected'].every(key => typeof check[key] === 'string')
    && ['pass', 'fail', 'skip', 'unknown'].includes(String(check.state));
}

export function sameEntryChecks(left?: EntryChecks, right?: EntryChecks): boolean {
  if (!left || !right) return left === right;
  return left.requireMomentum === right.requireMomentum && left.confirmationPolls === right.confirmationPolls
    && (['maxSpreadCents', 'minSecondsRemaining', 'maxAskChaseCents', 'maxReversalDollars'] as const).every(key => sameNumber(left[key], right[key]));
}

export function ruleObservation(runtime: BotRuntime | undefined, rules: EntryRule[], now = Date.now(), checks?: EntryChecks): RuleObservation {
  const evaluation = runtime?.ruleEvaluation;
  if (!evaluation || !Array.isArray(evaluation.rules) || !Array.isArray(evaluation.rows) || !Array.isArray(evaluation.checks)
      || typeof evaluation.decision !== 'string' || typeof evaluation.reason !== 'string'
      || !evaluation.checks.every(validCheck)
      || !evaluation.rows.every(row => row && typeof row.ruleId === 'string' && Array.isArray(row.checks) && row.checks.every(validCheck))
      || !Number.isFinite(Date.parse(evaluation.at)) || evaluation.ticker !== runtime?.market?.ticker) return { state: 'missing' };
  if (!sameEntryRules(rules, evaluation.rules) || (checks && !sameEntryChecks(checks, runtime?.settings?.entryChecks))) return { state: 'changed' };
  const age = now - Date.parse(evaluation.at);
  const live = runtime.processAlive && runtime.state === 'healthy' && age >= -2000 && age <= (runtime.staleAfterSeconds ?? 45) * 1000;
  return { state: live ? 'live' : 'historical', evaluation };
}

export function ruleVerdict(rule: EntryRule, observation: RuleObservation) {
  if (!rule.enabled) return { state: 'disabled', label: 'Disabled' };
  const evaluation = observation.evaluation;
  if (!evaluation) return { state: 'unknown', label: observation.state === 'changed' ? 'Not evaluated' : 'Awaiting sample' };
  const row = evaluation.rows.find(item => item.ruleId === rule.id);
  if (!row) return { state: 'unknown', label: 'Not evaluated' };
  const reported = [...row.checks, ...evaluation.checks];
  if (row.selected && !reported.some(check => check.state === 'fail') && evaluation.decision.startsWith('BUY ')) {
    return reported.some(check => check.state === 'unknown') ? { state: 'unknown', label: 'Incomplete observations' } : { state: 'pass', label: 'Checks passed' };
  }
  if (row.matched && !row.selected && evaluation.selectedRuleId) return { state: 'skip', label: 'Lower priority' };
  if (row.checks.some(check => check.state === 'fail') || evaluation.checks.some(check => check.state === 'fail')) return { state: 'fail', label: 'Blocked' };
  return { state: 'unknown', label: 'Not evaluated' };
}
