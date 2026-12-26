import { Minus, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { parseResearchLine } from '../../lib/nbaResearch';
import { SelectMenu } from '../ui/SelectMenu';

const LOCATIONS = [{ value: 'all', label: 'Home & away' }, { value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }];

type Props = {
  lineInput: string;
  onLineChange: (value: string) => void;
  window: number;
  onWindowChange: (value: number) => void;
  minimumMinutes: number;
  onMinutesChange: (value: number) => void;
  location: string;
  onLocationChange: (value: string) => void;
  side: 'over' | 'under';
  onSideChange: (value: 'over' | 'under') => void;
  onReset: () => void;
  onClose: () => void;
};

export function NbaFilters(props: Props) {
  const line = parseResearchLine(props.lineInput);
  return (
    <aside id="nba-filters" className="nba-filters nba-desk-panel" aria-label="Research filters">
      <header className="nba-panel-heading"><span><SlidersHorizontal size={14}/>Filters</span><div className="nba-filter-actions"><button type="button" onClick={props.onReset} aria-label="Reset filters" title="Reset filters"><RotateCcw size={13}/></button><button type="button" onClick={props.onClose} aria-label="Hide research filters"><X size={14}/></button></div></header>
      <div className="nba-filter-content">
        <fieldset><legend>Compare</legend><div className="nba-side-options"><button type="button" aria-pressed={props.side === 'over'} className="nba-side-over" onClick={() => props.onSideChange('over')}>Over</button><button type="button" aria-pressed={props.side === 'under'} className="nba-side-under" onClick={() => props.onSideChange('under')}>Under</button></div></fieldset>
        <div className="nba-line-field"><label htmlFor="nba-example-line">Example line</label><div><button type="button" aria-label="Decrease example line by 0.5" disabled={line === null || line <= 0} onClick={() => props.onLineChange(Math.max(0, line! - .5).toFixed(1))}><Minus size={14}/></button><input id="nba-example-line" type="number" min="0" max="200" step=".5" value={props.lineInput} aria-invalid={line === null} onChange={event => props.onLineChange(event.target.value)}/><button type="button" aria-label="Increase example line by 0.5" disabled={line === null || line >= 200} onClick={() => props.onLineChange(Math.min(200, line! + .5).toFixed(1))}><Plus size={14}/></button></div></div>
        {line === null && <p className="nba-input-help" role="status">Enter a line from 0 to 200.</p>}
        <fieldset><legend>Recent games</legend><div className="nba-filter-options" role="group" aria-label="Recent games">{[5, 10].map(value => <button type="button" key={value} aria-pressed={props.window === value} onClick={() => props.onWindowChange(value)}>Last {value}</button>)}</div></fieldset>
        <fieldset><legend>Minimum minutes</legend><div className="nba-filter-options nba-minutes-options" role="group" aria-label="Minimum minutes">{[0, 20, 30, 35].map(value => <button type="button" key={value} aria-pressed={props.minimumMinutes === value} onClick={() => props.onMinutesChange(value)}>{value ? `${value}+` : 'Any'}</button>)}</div></fieldset>
        <div className="nba-location-field"><span>Location</span><SelectMenu label="Location" value={props.location} options={LOCATIONS} onChange={props.onLocationChange}/></div>
      </div>
      <footer>Latest {props.window} example games. Green matches your selected side; amber is on the line.</footer>
    </aside>
  );
}
