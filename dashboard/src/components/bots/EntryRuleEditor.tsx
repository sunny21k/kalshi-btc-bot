import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import type { RuleDraft } from '../../lib/botSettings';
import type { RuleObservation } from '../../lib/ruleEvaluation';
import { RuleCheckIndicator } from './RuleCheckIndicator';

export function EntryRuleEditor({ rule, index, botId, total, observation, onChange, onRemove, onMove }: {
  rule: RuleDraft; index: number; botId: string; total: number;
  observation?: RuleObservation;
  onChange: (rule: RuleDraft) => void; onRemove: () => void; onMove: (direction: -1 | 1) => void;
}) {
  const checks = observation?.evaluation?.rows.find(row => row.ruleId === rule.id)?.checks ?? [];
  const indicator = (key: string) => <RuleCheckIndicator check={checks.find(check => check.key === key)} disabled={!rule.enabled} />;
  const field = (key: 'maxMinutesLeft' | 'minBtcDistance' | 'minPercent' | 'maxPercent', label: string, min: string, max?: string) => (
    <label className="rule-field" htmlFor={`${rule.id}-${key}`}><span>{label}</span>
      <input id={`${rule.id}-${key}`} type="number" inputMode="decimal" step="0.01" min={min} max={max}
        value={rule[key]} onChange={event => onChange({ ...rule, [key]: event.target.value })} />
    </label>
  );
  return <section className={`entry-rule-editor ${rule.enabled ? '' : 'entry-rule-disabled'}`} aria-label={`Rule ${index + 1}: ${rule.name}`}>
    <div className="entry-rule-toolbar">
      <label><input type="checkbox" checked={rule.enabled} onChange={event => onChange({ ...rule, enabled: event.target.checked })} /> Rule {index + 1} · {rule.enabled ? 'Enabled' : 'Disabled'}</label>
      <div>
        <button type="button" disabled={index === 0} title="Move rule up" aria-label={`Move rule ${index + 1} up`} onClick={() => onMove(-1)}><ArrowUp size={14} /></button>
        <button type="button" disabled={index === total - 1} title="Move rule down" aria-label={`Move rule ${index + 1} down`} onClick={() => onMove(1)}><ArrowDown size={14} /></button>
        <button type="button" className="money-negative" title="Remove rule" aria-label={`Remove rule ${index + 1}`} onClick={onRemove}><Trash2 size={14} /></button>
      </div>
    </div>
    <label className="rule-field rule-builder-name" htmlFor={`${rule.id}-name`}><span>Rule name</span><input id={`${rule.id}-name`} maxLength={60} value={rule.name} onChange={event => onChange({ ...rule, name: event.target.value })} /></label>
    <div className={`rule-builder-flow ${observation?.state === 'historical' ? 'rule-builder-historical' : ''}`}>
      <div className="rule-builder-condition"><span className="rule-connector">WHEN</span>{field('maxMinutesLeft', 'Minutes left · at most', '.01', '15')}{indicator('time')}</div>
      <div className="rule-builder-condition"><span className="rule-connector">AND</span>{field('minBtcDistance', 'BTC distance ($) · at least', '0', '10000000')}{indicator('distance')}</div>
      <div className="rule-builder-condition"><span className="rule-connector">BUY</span><label className="rule-field" htmlFor={`${rule.id}-side`}><span>Buy side</span><select id={`${rule.id}-side`} value={rule.side} onChange={event => onChange({ ...rule, side: event.target.value as RuleDraft['side'] })}>
        {!['btc15_paper', 'btc15_no_live'].includes(botId) && <><option value="BOTH">YES or NO</option><option value="YES">YES only</option></>}<option value="NO">NO only</option>
      </select></label>{indicator('side')}</div>
      <div className="rule-builder-condition"><span className="rule-connector">AT</span><div className="rule-builder-price-range">{field('minPercent', 'Minimum entry (%)', '.01', '99.99')}<span aria-hidden="true">–</span>{field('maxPercent', 'Maximum entry (%)', '.01', '99.99')}</div>{indicator('price')}</div>
      <div className="rule-builder-condition"><span className="rule-connector">AND</span><label className="entry-rule-direction rule-builder-direction"><input type="checkbox" checked={rule.requireDirection} onChange={event => onChange({ ...rule, requireDirection: event.target.checked })} /> Require 3 consecutive BTC moves in the buy direction</label>{indicator('direction')}</div>
    </div>
  </section>;
}
