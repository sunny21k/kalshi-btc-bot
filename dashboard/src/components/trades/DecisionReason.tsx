import { Check, Minus, X } from 'lucide-react';
import type { DecisionExplanation } from '../../lib/decisionReasons';

export function DecisionReason({ explanation, label }: { explanation: DecisionExplanation; label?: string }) {
  return <section className="decision-reason" aria-label={label || 'Decision explanation'}>
    {label && <h3>{label}</h3>}
    <strong className="decision-reason-title">{explanation.title}</strong>
    <p>{explanation.summary}</p>
    {!!explanation.facts.length && <div className="decision-checks">{explanation.facts.map((check, index) => <div key={index} className={`decision-check decision-check-${check.state}`}>
      <span className="decision-check-state" aria-label={check.state}>{check.state === 'pass' ? <Check size={14} /> : check.state === 'fail' ? <X size={14} /> : <Minus size={14} />}</span>
      <div><strong>{check.rule ? `${check.rule} · ` : ''}{check.label}</strong><span>Observed: {check.actual}</span><span>Required: {check.expected}</span></div>
    </div>)}</div>}
    {explanation.raw && <details className="decision-raw"><summary>Recorded message</summary><p>{explanation.raw}</p></details>}
  </section>;
}
