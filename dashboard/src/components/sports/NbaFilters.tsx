import { Minus, Plus, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { LINE_STEP } from '../../lib/lineDrag';
import { parseResearchLine } from '../../lib/nbaResearch';
import type { NbaContextFiltersProps } from './NbaContextFilters';
import { NbaFilterGroups } from './NbaFilterGroups';
import { NbaGameCount } from './NbaGameCount';
import { MAX_GAME_COUNT, lookbackLabel, seasonLabel } from '../../lib/nbaFilters';
import type { MinutesRange, NbaTeam, ResearchSeason, ResearchWindow } from '../../types/sports';

const LOCATIONS = [{ value: 'all', label: 'All', description: 'Home & away' }, { value: 'home', label: 'Home', description: 'Home games' }, { value: 'away', label: 'Away', description: 'Away games' }];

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
  availableGames?: number;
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
  context?: NbaContextFiltersProps;
};

export function NbaFilters(props: Props) {
  const line = parseResearchLine(props.lineInput);
  const emptyLine = props.lineInput.trim() === '';
  return (
    <aside id="nba-filters" className="nba-filters nba-desk-panel" aria-label="Research filters">
      <header className="nba-panel-heading"><span><SlidersHorizontal size={14}/>Filters</span><div className="nba-filter-actions"><button type="button" onClick={props.onReset} aria-label="Reset filters" title="Reset filters"><RotateCcw size={13}/></button><button type="button" onClick={props.onClose} aria-label="Hide research filters"><X size={14}/></button></div></header>
      <div className="nba-filter-content">
        <div className="nba-filter-row"><span>Season</span><div className="nba-filter-options nba-season-options" role="group" aria-label="Season">{(['current', 'previous', 'all'] as const).map(value => <button type="button" key={value} aria-pressed={props.season === value} onClick={() => props.onSeasonChange(value)}>{value === 'all' ? 'All' : seasonLabel(props.currentSeason - (value === 'previous' ? 1 : 0))}</button>)}</div></div>
        <div className="nba-filter-row"><span>Games</span><div className="nba-games-controls"><div className="nba-filter-options nba-lookback-options" role="group" aria-label="Recent games">{([5, 10, 20, 'max'] as const).map(value => <button type="button" key={value} aria-label={lookbackLabel(value)} title={value === 'max' ? `Up to ${MAX_GAME_COUNT} recent games in the selected seasons` : lookbackLabel(value)} aria-pressed={props.window === value} onClick={() => props.onWindowChange(value)}>{value === 'max' ? 'Max' : value}</button>)}</div><NbaGameCount value={props.window} available={props.availableGames ?? props.matchingGames} onChange={props.onWindowChange}/></div></div>
        <div className="nba-filter-row"><span>Line</span><div className="nba-compare-controls">
          <div className="nba-side-options" role="group" aria-label="Compare"><button type="button" aria-pressed={props.side === 'over'} className="nba-side-over" onClick={() => props.onSideChange('over')}>Over</button><button type="button" aria-pressed={props.side === 'under'} className="nba-side-under" onClick={() => props.onSideChange('under')}>Under</button></div>
          <div className="nba-line-field"><label className="sr-only" htmlFor="nba-comparison-line">Comparison line</label><div><button type="button" aria-label="Decrease comparison line by 0.5" disabled={line === null || line <= 0} onClick={() => props.onLineChange(String(Math.max(0, line! - LINE_STEP)))}><Minus size={12}/></button><input id="nba-comparison-line" type="number" min="0" max="200" step={LINE_STEP} value={props.lineInput} placeholder="Set line" title="Type a line or press + to start. Drag the chart's line label to adjust it." aria-describedby="nba-line-help" aria-invalid={line === null && !emptyLine} onChange={event => props.onLineChange(event.target.value)} onBlur={() => { if (line !== null) props.onLineChange(String(line)); }}/><button type="button" aria-label="Increase comparison line by 0.5" disabled={(!emptyLine && line === null) || (line !== null && line >= 200)} onClick={() => props.onLineChange(String(Math.min(200, (line ?? 0) + LINE_STEP)))}><Plus size={12}/></button></div></div>
        </div></div>
        <span id="nba-line-help" className="sr-only" role={line === null ? 'status' : undefined}>Type a line from 0 to 200 in 0.5 steps, or press + to start at 0.5. Drag the line label on the chart to adjust it.</span>
        <div className="nba-filter-row"><span>Location</span><div className="nba-filter-options nba-location-options" role="group" aria-label="Location">{LOCATIONS.map(option => <button key={option.value} type="button" aria-label={option.description} aria-pressed={props.location === option.value} onClick={() => props.onLocationChange(option.value)}>{option.label}</button>)}</div></div>
        <NbaFilterGroups minutes={props.minutesRange} maximumMinutes={props.maximumMinutes} onMinutesChange={props.onMinutesChange} h2h={props.h2h} opponent={props.opponent} onH2hChange={props.onH2hChange} context={props.context}/>
      </div>
      <footer className="nba-filter-footer">
        <div className="nba-filter-summary" role="status"><span>{props.loading ? 'Loading season…' : <><strong>{props.matchingGames}</strong> matching games</>}</span><span>{props.window === 'max' ? 'Max' : `L${props.window}`}{props.h2h && props.opponent ? ` · ${props.opponent.code}` : ''}</span></div>
      </footer>
    </aside>
  );
}
