import React from 'react';
import { formatMinutes, moveMinutesHandle, normalizeMinutesRange } from '../../lib/minutesRange';
import type { MinutesRange } from '../../types/sports';

type Props = { value: MinutesRange; maximum: number; onChange: (value: MinutesRange) => void };

export function MinutesRangeSlider({ value, maximum, onChange }: Props) {
  const id = React.useId();
  const [activeHandle, setActiveHandle] = React.useState<'lower' | 'upper'>('upper');
  const [lower, upper] = normalizeMinutesRange(value, maximum);
  const percent = (minutes: number) => maximum > 0 ? minutes / maximum * 100 : 0;
  return (
    <div className="minutes-range" role="group" aria-label="Minutes range">
      <div className="minutes-range-heading"><span>Minutes</span><output htmlFor={`${id}-lower ${id}-upper`}>{formatMinutes(lower)} – {formatMinutes(upper)} <small>min</small></output></div>
      <div className="minutes-range-track">
        <div className="minutes-range-rail"/><div className="minutes-range-selection" style={{ left: `${percent(lower)}%`, width: `${percent(upper) - percent(lower)}%` }}/>
        <input id={`${id}-lower`} type="range" className="minutes-range-input minutes-range-lower" min="0" max={maximum} step="0.1" value={lower} disabled={maximum <= 0} aria-label="Minutes from" aria-valuemax={upper} aria-valuetext={`${formatMinutes(lower)} minutes`} style={{ zIndex: activeHandle === 'lower' || lower >= maximum ? 4 : 2 }} onFocus={() => setActiveHandle('lower')} onChange={event => onChange(moveMinutesHandle([lower, upper], 'lower', Number(event.target.value), maximum))}/>
        <input id={`${id}-upper`} type="range" className="minutes-range-input minutes-range-upper" min="0" max={maximum} step="0.1" value={upper} disabled={maximum <= 0} aria-label="Minutes to" aria-valuemin={lower} aria-valuetext={`${formatMinutes(upper)} minutes`} style={{ zIndex: activeHandle === 'upper' && lower < maximum ? 4 : 3 }} onFocus={() => setActiveHandle('upper')} onChange={event => onChange(moveMinutesHandle([lower, upper], 'upper', Number(event.target.value), maximum))}/>
      </div>
      <div className="minutes-range-scale"><span>0</span><span>{maximum > 0 ? `${formatMinutes(maximum)} max` : 'No minutes recorded'}</span></div>
    </div>
  );
}
