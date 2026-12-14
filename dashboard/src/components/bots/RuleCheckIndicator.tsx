import { Check, Minus, X } from 'lucide-react';
import type { RuleCheck } from '../../types/bots';

export function RuleCheckIndicator({ check, disabled = false }: { check?: RuleCheck; disabled?: boolean }) {
  const state = disabled ? 'skip' : check?.state ?? 'unknown';
  const label = disabled ? 'Disabled' : state === 'pass' ? 'Passed' : state === 'fail' ? 'Blocked' : state === 'skip' ? 'Not required' : 'Not evaluated';
  const Icon = state === 'pass' ? Check : state === 'fail' ? X : Minus;
  const detail = check ? `${label}: ${check.label}. Observed ${check.actual}. Required ${check.expected}.` : label;
  return <span className={`rule-check-indicator rule-check-${state}`} title={detail} aria-label={detail}>
    <Icon size={13} aria-hidden="true" /><span>{label}</span>
  </span>;
}
