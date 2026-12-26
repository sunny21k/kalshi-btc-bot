import { Minus, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { LINE_STEP } from '../../lib/lineDrag';
import { parseResearchLine } from '../../lib/nbaResearch';
import { SelectMenu } from '../ui/SelectMenu';
import { NbaMinutesFilter } from './NbaMinutesFilter';
import { lookbackLabel, seasonLabel } from '../../lib/nbaFilters';
import type { MinutesRange, NbaTeam, ResearchSeason, ResearchWindow } from '../../types/sports';

const LOCATIONS = [{ value: 'all', label: 'Home & away' }, { value: 'home', label: 'Home' }, { value: 'away', label: 'Away' }];

type Props = {
  lineInput: string;
  onLineChange: (value: string) => void;
  window: ResearchWindow;
  onWindowChange: (value: ResearchWindow) => void;
  season: ResearchSeason;
  currentSeason: number;
  onSeasonChange: (value: ResearchSeason) => void;
  h2h: boolean;
  opponent: NbaTeam | null;
  onH2hChange: (value: boolean) => void;
  matchingGames: number;
  loading?: boolean;
  minutesRange: MinutesRange;
  maximumMinutes: number;
  onMinutesChange: (value: MinutesRange) => void;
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
        <fieldset className="nba-filter-wide"><legend>Season</legend><div className="nba-filter-options nba-season-options" role="group" aria-label="Season">{(['current', 'previous'] as const).map(value => <button type="button" key={value} aria-pressed={props.season === value} onClick={() => props.onSeasonChange(value)}><span>{seasonLabel(props.currentSeason - (value === 'previous' ? 1 : 0))}</span><small>{value === 'current' ? 'Current' : 'Previous'}</small></button>)}</div></fieldset>
        <fieldset className="nba-filter-wide"><legend>Recent games</legend><div className="nba-filter-options nba-lookback-options" role="group" aria-label="Recent games">{([5, 10, 20, 'max'] as const).map(value => <button type="button" key={value} aria-pressed={props.window === value} onClick={() => props.onWindowChange(value)}>{lookbackLabel(value)}</button>)}</div></fieldset>
        <fieldset className="nba-filter-wide"><legend>Opponent</legend><div className="nba-filter-options nba-h2h-options" role="group" aria-label="Opponent matchup"><button type="button" aria-pressed={!props.h2h} onClick={() => props.onH2hChange(false)}>All teams</button><button type="button" aria-pressed={props.h2h} disabled={!props.opponent} onClick={() => props.onH2hChange(true)} title={props.opponent ? `Head to head against ${props.opponent.name}` : 'Choose a player from a scheduled game'}>{props.opponent?.logo && <img src={props.opponent.logo} alt="" width="16" height="16"/>}H2H{props.opponent ? ` · ${props.opponent.code}` : ''}</button></div></fieldset>
        <fieldset><legend>Compare</legend><div className="nba-side-options"><button type="button" aria-pressed={props.side === 'over'} className="nba-side-over" onClick={() => props.onSideChange('over')}>Over</button><button type="button" aria-pressed={props.side === 'under'} className="nba-side-under" onClick={() => props.onSideChange('under')}>Under</button></div></fieldset>
        <div className="nba-line-field"><label htmlFor="nba-comparison-line">Comparison line</label><div><button type="button" aria-label="Decrease comparison line by 0.5" disabled={line === null || line <= 0} onClick={() => props.onLineChange(String(Math.max(0, line! - LINE_STEP)))}><Minus size={14}/></button><input id="nba-comparison-line" type="number" min="0" max="200" step={LINE_STEP} value={props.lineInput} aria-invalid={line === null} onChange={event => props.onLineChange(event.target.value)} onBlur={() => { if (line !== null) props.onLineChange(String(line)); }}/><button type="button" aria-label="Increase comparison line by 0.5" disabled={line === null || line >= 200} onClick={() => props.onLineChange(String(Math.min(200, line! + LINE_STEP)))}><Plus size={14}/></button></div></div>
        {line === null && <p className="nba-input-help" role="status">Enter a line from 0 to 200 in 0.5 steps.</p>}
        <div className="nba-location-field nba-filter-wide"><span>Location</span><SelectMenu label="Location" value={props.location} options={LOCATIONS} onChange={props.onLocationChange}/></div>
        <NbaMinutesFilter value={props.minutesRange} maximum={props.maximumMinutes} onChange={props.onMinutesChange}/>
      </div>
      <footer aria-live="polite">{props.loading ? 'Loading season…' : `${props.matchingGames} matching games · ${lookbackLabel(props.window)}`}{props.h2h && props.opponent ? ` vs ${props.opponent.code}` : ''}<span>Green matches {props.side}. Max uses all available games in this season.</span></footer>
    </aside>
  );
}
