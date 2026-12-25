import React from 'react';
import { ChevronDown, Clock3 } from 'lucide-react';
import { formatMinutes, normalizeMinutesRange } from '../../lib/minutesRange';
import type { MinutesRange } from '../../types/sports';
import { MinutesRangeSlider } from '../ui/MinutesRangeSlider';

type Props = { value: MinutesRange; maximum: number; onChange: (value: MinutesRange) => void };
type PanelProps = Props & { id: string; open: boolean; onToggle: () => void };
export function NbaMinutesFilterPanel({ value, maximum, onChange, id, open, onToggle }: PanelProps) {
  const [lower, upper] = normalizeMinutesRange(value, maximum);
  const active = lower > 0 || upper < maximum;
  return <section className="nba-minutes-disclosure" data-open={open}>
    <button id={`${id}-trigger`} className="nba-minutes-tab" type="button" aria-expanded={open} aria-controls={id} data-active={active} onClick={onToggle}><Clock3 size={14}/><span>Minutes</span><span className="nba-minutes-value">{maximum > 0 ? `${formatMinutes(lower)}–${formatMinutes(upper)} min` : 'No log yet'}</span><ChevronDown size={13}/></button>
    <div id={id} className="nba-minutes-panel" role="region" aria-labelledby={`${id}-trigger`} aria-hidden={!open} inert={!open}><div><MinutesRangeSlider value={value} maximum={maximum} onChange={onChange} compact/></div></div>
  </section>;
}
export function NbaMinutesFilter(props: Props) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  return <NbaMinutesFilterPanel {...props} id={id} open={open} onToggle={() => setOpen(previous => !previous)}/>;
}
