import React from 'react';
import { moveNumberRangeHandle, normalizeNumberRange, rangeLimit, type NumberRange } from '../../lib/numberRange';

type Props = { value: NumberRange; maximum: number; onChange: (value: NumberRange) => void; label: string; unit: string; ariaUnit?: string; step?: number; compact?: boolean; available?: boolean };

export function NumberRangeSlider({ value, maximum, onChange, label, unit, ariaUnit = unit, step = 1, compact = false, available = true }: Props) {
  const id = React.useId();
  const [activeHandle, setActiveHandle] = React.useState<'lower' | 'upper'>('upper');
  const limit = rangeLimit(maximum, step);
  const [lower, upper] = normalizeNumberRange(value, limit, step);
  const percent = (number: number) => limit > 0 ? number / limit * 100 : 0;
  const format = (number: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(number);
  return <div className="minutes-range" role="group" aria-label={`${label} range`}>
    <div className={compact ? 'minutes-range-heading sr-only' : 'minutes-range-heading'}><span>{label}</span><output htmlFor={`${id}-lower ${id}-upper`}>{available ? `${format(lower)} – ${format(upper)}` : '—'} <small>{unit}</small></output></div>
    <div className="minutes-range-track">
      <div className="minutes-range-rail"/><div className="minutes-range-selection" style={{ left: `${percent(lower)}%`, width: `${percent(upper) - percent(lower)}%` }}/>
      <input id={`${id}-lower`} type="range" className="minutes-range-input minutes-range-lower" min="0" max={limit} step={step} value={lower} disabled={!available || limit <= 0} aria-label={`${label} from`} aria-valuemax={upper} aria-valuetext={`${format(lower)} ${ariaUnit}`} style={{ zIndex: activeHandle === 'lower' || lower >= limit ? 4 : 2 }} onFocus={() => setActiveHandle('lower')} onChange={event => onChange(moveNumberRangeHandle([lower, upper], 'lower', Number(event.target.value), limit, step))}/>
      <input id={`${id}-upper`} type="range" className="minutes-range-input minutes-range-upper" min="0" max={limit} step={step} value={upper} disabled={!available || limit <= 0} aria-label={`${label} to`} aria-valuemin={lower} aria-valuetext={`${format(upper)} ${ariaUnit}`} style={{ zIndex: activeHandle === 'upper' && lower < limit ? 4 : 3 }} onFocus={() => setActiveHandle('upper')} onChange={event => onChange(moveNumberRangeHandle([lower, upper], 'upper', Number(event.target.value), limit, step))}/>
    </div>
    <div className="minutes-range-scale"><span>0</span><span>{available ? `${format(limit)} max` : `No ${ariaUnit} recorded`}</span></div>
  </div>;
}
