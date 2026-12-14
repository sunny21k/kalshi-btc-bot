import React from 'react';
import { ListChecks, SlidersHorizontal } from 'lucide-react';
import type { BotStatus, RuleCheck } from '../../types/bots';
import { ruleObservation, ruleVerdict, sameEntryRules, sameEntryChecks } from '../../lib/ruleEvaluation';
import { fmtDateTime } from '../../utils/format';
import { RuleCheckIndicator } from './RuleCheckIndicator';
import { BotSettings } from './BotSettings';

export function RuleMonitor({ bot, onSaved }: { bot?: BotStatus; onSaved?: () => Promise<void> }) {
  const [editing, setEditing] = React.useState(false);
  if (!bot || bot.id === 'scalp_paper') return null;
  const saved = bot.settings?.entryRules ?? [];
  const reported = bot.runtime?.ruleEvaluation;
  const reportedObservation = reported && Array.isArray(reported.rules) ? ruleObservation(bot.runtime, reported.rules) : undefined;
  const rules = bot.runtime?.processAlive ? reportedObservation?.evaluation?.rules ?? bot.runtime.settings?.entryRules ?? saved : saved;
  const observation = ruleObservation(bot.runtime, rules);
  const evaluation = observation.evaluation;
  const pending = bot.runtime?.processAlive && (!sameEntryRules(saved, rules)
    || (!!bot.settings?.entryChecks && !sameEntryChecks(bot.settings.entryChecks, bot.runtime.settings?.entryChecks)));
  const labels = { live: 'Latest sample', historical: 'Previous sample', changed: 'Saved changes pending', missing: 'No rule observations' };
  const common = evaluation?.checks.filter(check => !['target', 'countdown'].includes(check.key) || check.state !== 'pass') ?? [];
  return <section className="rule-monitor" aria-label="Entry rule conditions">
    <header className="rule-monitor-heading"><div><h3><ListChecks size={15} /> Entry rules</h3><span>{labels[observation.state]}{evaluation?.at && <> · <time dateTime={evaluation.at}>{fmtDateTime(evaluation.at)}</time></>}{pending && ' · Saved changes pending'}</span></div>
      <button type="button" className="bot-settings-trigger" onClick={() => setEditing(true)} aria-haspopup="dialog"><SlidersHorizontal size={14} /> Edit rules</button>
    </header>
    <div className={`rule-monitor-list ${observation.state === 'historical' ? 'rule-monitor-historical' : ''}`}>
      {rules.map((rule, index) => {
        const verdict = ruleVerdict(rule, observation);
        const row = evaluation?.rows.find(item => item.ruleId === rule.id);
        const checks = row?.checks ?? [];
        const facts = [
          ['time', 'Time left', `${rule.maxMinutesLeft} min max`],
          ['distance', 'BTC distance', `$${Number(rule.minBtcDistance).toLocaleString()} min`],
          ['side', 'Buy side', rule.side === 'BOTH' ? 'YES or NO' : rule.side],
          ['price', 'Entry price', `${Number((Number(rule.priceRange.min) * 100).toFixed(2))}–${Number((Number(rule.priceRange.max) * 100).toFixed(2))}¢`],
          ['direction', 'Consecutive moves', rule.requireDirection ? '3 matching moves' : 'Off'],
        ];
        return <div className={`rule-monitor-rule ${!rule.enabled ? 'rule-monitor-disabled' : ''}`} key={rule.id}>
          <div className="rule-monitor-name"><span className="rule-order">{String(index + 1).padStart(2, '0')}</span><strong>{rule.name}</strong><span className={`rule-verdict rule-verdict-${verdict.state}`}>{verdict.label}</span></div>
          <dl className="rule-monitor-conditions">{facts.map(([key, label, required]) => {
            const check = checks.find(item => item.key === key);
            return <div key={key}><dt>{label}</dt><dd>{required}</dd><div className="rule-monitor-observed"><RuleCheckIndicator check={check} disabled={!rule.enabled} />{check && <small>{check.actual}</small>}</div></div>;
          })}</dl>
          {!!row?.selected && <details className="rule-extra-checks"><summary>Execution checks</summary><CheckList checks={checks.filter(check => !facts.some(([key]) => key === check.key))} /></details>}
        </div>;
      })}
      {!rules.length && <p className="rule-monitor-empty">No entry rules enabled.</p>}
    </div>
    {!!common.length && <details className="rule-extra-checks rule-shared-checks"><summary>Market checks</summary><CheckList checks={common} /></details>}
    {evaluation?.reason && <p className="rule-monitor-decision">{evaluation.reason}{evaluation.decision.startsWith('BUY ') && bot.runtime?.decision?.reason ? ` · ${bot.runtime.decision.reason}` : ''}</p>}
    {editing && <BotSettings bot={bot} onClose={() => setEditing(false)} onSaved={onSaved} initialSection="rules" />}
  </section>;
}

function CheckList({ checks }: { checks: RuleCheck[] }) {
  return <dl className="rule-observation-list">{checks.map(check => <div key={check.key}><dt>{check.label}</dt><dd><RuleCheckIndicator check={check} /><span>{check.actual} · {check.expected}</span></dd></div>)}</dl>;
}
