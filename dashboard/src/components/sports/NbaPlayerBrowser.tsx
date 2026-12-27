import React from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search } from 'lucide-react';
import { useNbaSchedule } from '../../hooks/useNbaSchedule';
import { useSidebarViewport } from '../../hooks/useSidebarViewport';
import { nbaDate, nbaMatchupMatches, shiftNbaDate } from '../../lib/nbaFeed';
import type { NbaSelection } from '../../types/sports';
import { SubjectSilhouette } from '../ui/SubjectSilhouette';
import { NbaGameGroup } from './NbaGameGroup';

export function NbaPlayerBrowser({ selected, onSelect, onDateChange }: { selected: string; onSelect: (value: NbaSelection) => void; onDateChange?: () => void }) {
  const sidebar = React.useRef<HTMLElement>(null);
  useSidebarViewport(sidebar);
  const [date, setDate] = React.useState(nbaDate);
  const [query, setQuery] = React.useState('');
  const [opened, setOpened] = React.useState<Record<string, boolean>>({});
  const { games, rosters, loading, error, reload } = useNbaSchedule(date);
  const matches = games.filter(game => nbaMatchupMatches(game, rosters, query));
  const today = nbaDate();
  const label = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
  const changeDate = (next: string) => { setDate(next); setQuery(''); setOpened({}); onDateChange?.(); };
  return <aside ref={sidebar} className="nba-browser nba-desk-panel" aria-label="NBA games and players">
    <header className="nba-panel-heading"><span><SubjectSilhouette subject="basketball" size={17}/>Games</span><button type="button" onClick={reload} aria-label="Refresh NBA games and rosters" disabled={loading}><RefreshCw size={13}/></button></header>
    <div className="nba-browser-controls">
      <div className="nba-slate-date"><button type="button" aria-label="Previous day" onClick={() => changeDate(shiftNbaDate(date, -1))}><ChevronLeft size={14}/></button><time dateTime={date}>{label}</time><button type="button" aria-label="Next day" onClick={() => changeDate(shiftNbaDate(date, 1))}><ChevronRight size={14}/></button></div>
      <div className="nba-slate-count"><span>{loading ? 'Loading games…' : `${games.length} games · ET`}</span><button type="button" disabled={date === today} onClick={() => changeDate(today)}>Today</button></div>
      <label className="nba-profile-search"><Search size={13}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Player or team" aria-label="Search players or teams"/></label>
    </div>
    <div className="nba-slate-list" role="region" aria-label="Scroll NBA games and rosters" tabIndex={0} aria-busy={loading}>
      {loading && <div className="nba-roster-loading" role="status" aria-label="Loading NBA games">{[1, 2, 3].map(value => <span key={value} className="skeleton"/>)}</div>}
      {error && <p className="nba-roster-error" role="alert">{error}<button type="button" onClick={reload}>Try again</button></p>}
      {!loading && !error && !games.length && <p className="nba-empty-search">No games published for this date. Try another day.</p>}
      {!loading && !error && games.length > 0 && !matches.length && <p className="nba-empty-search">No players or teams match. Try another search.</p>}
      {matches.map((game, index) => <NbaGameGroup key={game.id} game={game} rosters={rosters} query={query} open={opened[game.id] ?? index === 0} selected={selected} onToggle={() => setOpened(previous => ({ ...previous, [game.id]: !(previous[game.id] ?? index === 0) }))} onSelect={onSelect} onRetry={reload}/>)}
    </div>
    <footer>Rosters, not confirmed lineups.<br/><a href="https://www.espn.com/nba/schedule" target="_blank" rel="noreferrer">Schedule & rosters · ESPN</a></footer>
  </aside>;
}
