import React from 'react';
import { formatMinutes, minutesLimit, moveMinutesHandle, normalizeMinutesRange } from '../../lib/minutesRange';
import type { MinutesRange } from '../../types/sports';

type Props = { value: MinutesRange; maximum: number; onChange: (value: MinutesRange) => void; compact?: boolean };

export function MinutesRangeSlider({ value, maximum, onChange, compact = false }: Props) {
  const id = React.useId();
  const [activeHandle, setActiveHandle] = React.useState<'lower' | 'upper'>('upper');
  const limit = minutesLimit(maximum);
  const [lower, upper] = normalizeMinutesRange(value, limit);
  const percent = (minutes: number) => limit > 0 ? minutes / limit * 100 : 0;
  return (
    <div className="minutes-range" role="group" aria-label="Minutes range">
      <div className={compact ? 'minutes-range-heading sr-only' : 'minutes-range-heading'}><span>Minutes</span><output htmlFor={`${id}-lower ${id}-upper`}>{formatMinutes(lower)} – {formatMinutes(upper)} <small>min</small></output></div>
      <div className="minutes-range-track">
        <div className="minutes-range-rail"/><div className="minutes-range-selection" style={{ left: `${percent(lower)}%`, width: `${percent(upper) - percent(lower)}%` }}/>
        <input id={`${id}-lower`} type="range" className="minutes-range-input minutes-range-lower" min="0" max={limit} step="0.5" value={lower} disabled={limit <= 0} aria-label="Minutes from" aria-valuemax={upper} aria-valuetext={`${formatMinutes(lower)} minutes`} style={{ zIndex: activeHandle === 'lower' || lower >= limit ? 4 : 2 }} onFocus={() => setActiveHandle('lower')} onChange={event => onChange(moveMinutesHandle([lower, upper], 'lower', Number(event.target.value), limit))}/>
        <input id={`${id}-upper`} type="range" className="minutes-range-input minutes-range-upper" min="0" max={limit} step="0.5" value={upper} disabled={limit <= 0} aria-label="Minutes to" aria-valuemin={lower} aria-valuetext={`${formatMinutes(upper)} minutes`} style={{ zIndex: activeHandle === 'upper' && lower < limit ? 4 : 3 }} onFocus={() => setActiveHandle('upper')} onChange={event => onChange(moveMinutesHandle([lower, upper], 'upper', Number(event.target.value), limit))}/>
      </div>
      <div className="minutes-range-scale"><span>0</span><span>{limit > 0 ? `${formatMinutes(limit)} max` : 'No minutes recorded'}</span></div>
    </div>
  );
}
