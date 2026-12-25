import React from 'react';
import { Info, SlidersHorizontal, X } from 'lucide-react';
import { BRANDS } from '../../content/brands';
import { NBA_DEMO_NOTICE, NBA_METRICS } from '../../content/nbaDemo';
import { compareResearchLine, comparisonOutcome, parseResearchLine, researchGames, researchSummary, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import { snapLine } from '../../lib/lineDrag';
import { maximumMinutes, normalizeMinutesRange } from '../../lib/minutesRange';
import { gameDate } from '../../lib/nbaGameDetails';
import { researchSeasonScope, researchSeasonLabel, upcomingOpponent } from '../../lib/nbaFilters';
import { appliedNbaFilters, type AppliedFilterId } from '../../lib/nbaAppliedFilters';
import { nbaDate } from '../../lib/nbaFeed';
import { maximumFga, playerRestContext } from '../../lib/nbaContext';
import { normalizeNumberRange } from '../../lib/numberRange';
import type { MinutesRange, NbaMetric, NbaProfile, NbaSelection, ResearchSeason, ResearchWindow } from '../../types/sports';
import { useNbaPlayerHistory } from '../../hooks/useNbaPlayerHistory';
import { AppLink } from '../layout/AppLink';
import { SiteFooter } from '../layout/SiteFooter';
import { SubjectSilhouette } from '../ui/SubjectSilhouette';
import { NbaFilters } from './NbaFilters';
import { NbaAppliedFilters } from './NbaAppliedFilters';
import { NbaGameLog } from './NbaGameLog';
import { NbaGameDetails } from './NbaGameDetails';
import { NbaOpponent } from './NbaOpponent';
import { NbaPlayerBrowser } from './NbaPlayerBrowser';
import { NbaPlayerSummary } from './NbaPlayerSummary';
import { NbaStatChart } from './NbaStatChart';

const EMPTY_PROFILE: NbaProfile = { id: '', name: 'Choose a player', initials: '', role: '', lines: { points: null, rebounds: null, assists: null, threes: null }, games: [], dataSource: 'recorded' };
export function NbaResearchPage({ overview = false, initialProfile }: { overview?: boolean; initialProfile?: NbaProfile }) {
  const [selection, setSelection] = React.useState<NbaSelection | null>(null);
  const [season, setSeason] = React.useState<ResearchSeason>('current');
  const [recentGames, setRecentGames] = React.useState<ResearchWindow>(20);
  const [h2h, setH2h] = React.useState(false);
  const today = nbaDate();
  const currentSeason = selection?.matchup.season ?? Number(today.slice(0, 4)) + (Number(today.slice(5, 7)) >= 7 ? 1 : 0);
  const seasonScope = researchSeasonScope(currentSeason, season);
  const seasonCaption = researchSeasonLabel(currentSeason, season);
  const opponent = upcomingOpponent(selection);
  const history = useNbaPlayerHistory(selection, seasonScope);
  const profile = history.profile ?? initialProfile ?? EMPTY_PROFILE;
  const hasProfile = !!profile.id;
  const [metric, setMetric] = React.useState<NbaMetric>('points');
  const [lineOverrides, setLineOverrides] = React.useState<Record<string, string>>({});
  const [playerMinutes, setPlayerMinutes] = React.useState<Record<string, MinutesRange>>({});
  const [b2bOnly, setB2bOnly] = React.useState(false);
  const [playerFga, setPlayerFga] = React.useState<Record<string, MinutesRange>>({});
  const [location, setLocation] = React.useState('all');
  const [side, setSide] = React.useState<'over' | 'under'>('over');
  const [filtersOpen, setFiltersOpen] = React.useState(true);
  const [filtersMoving, setFiltersMoving] = React.useState(false);
  const changeFilters = (open: boolean) => { setFiltersMoving(true); setFiltersOpen(open); };
  React.useEffect(() => {
    if (!filtersMoving) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setFiltersMoving(false); return; }
    const timer = window.setTimeout(() => setFiltersMoving(false), 250);
    return () => window.clearTimeout(timer);
  }, [filtersOpen, filtersMoving]);
  const filtersButton = React.useRef<HTMLButtonElement>(null);
  const [selectedGameId, setSelectedGameId] = React.useState<number | null>(null);
  const [gameDetailsOpen, setGameDetailsOpen] = React.useState(false);
  const inspectGame = (game: number) => { setSelectedGameId(game); setGameDetailsOpen(true); };
  const lineKey = `${profile.id}:${metric}`;
  const defaultLine = profile.lines[metric];
  const lineInput = lineOverrides[lineKey] ?? (defaultLine === null ? '' : String(snapLine(defaultLine)));
  const setLineInput = (value: string) => setLineOverrides(previous => ({ ...previous, [lineKey]: value }));
  const line = parseResearchLine(lineInput);
  const minutesMaximum = maximumMinutes(profile.games);
  const minutesKey = `${profile.id}:${seasonScope}`;
  const minutesRange = normalizeMinutesRange(playerMinutes[minutesKey] ?? [0, minutesMaximum], minutesMaximum);
  const setMinutesRange = (value: MinutesRange) => setPlayerMinutes(previous => ({ ...previous, [minutesKey]: normalizeMinutesRange(value, minutesMaximum) }));
  const fgaMaximum = maximumFga(profile.games);
  const fgaAvailable = profile.games.some(game => Number.isInteger(game.fieldGoalAttempts) && game.fieldGoalAttempts! >= 0);
  const fgaRange = normalizeNumberRange(playerFga[minutesKey] ?? [0, fgaMaximum], fgaMaximum);
  const fgaActive = fgaRange[0] > 0 || fgaRange[1] < fgaMaximum;
  const restContext = playerRestContext(profile.games);
  const games = researchGames(profile.games, recentGames, minutesRange, location, h2h ? opponent?.id ?? null : null, { b2bOnly, fgaRange: fgaActive ? fgaRange : null });
  const summary = researchSummary(games, metric, line);
  const stat = NBA_METRICS.find(item => item.id === metric)!;
  const appliedFilters = appliedNbaFilters({ season, currentSeason, window: recentGames, line, side, metric: stat.short, location, h2h, opponentCode: opponent?.code, minutes: minutesRange, maximumMinutes: minutesMaximum, b2bOnly, fgaRange, maximumFga: fgaMaximum });
  const selectedGame = games.find(game => game.game === selectedGameId) ?? games[games.length - 1] ?? null;
  const selectedResult = selectedGame ? compareResearchLine(selectedGame[metric], line) : 'neutral';

  const selectProfile = (value: NbaSelection) => {
    if (value.player.id === selection?.player.id && value.matchup.id === selection.matchup.id) return;
    setSelection(value);
    setSelectedGameId(null);
    setGameDetailsOpen(false);
  };
  const selectMetric = (value: NbaMetric) => {
    setMetric(value);
  };
  const changeSeason = (value: ResearchSeason) => { setSeason(value); setSelectedGameId(null); setGameDetailsOpen(false); };
  const changeH2h = (value: boolean) => { setH2h(value); setSelectedGameId(null); setGameDetailsOpen(false); };
  const removeFilter = (id: AppliedFilterId) => {
    if (id === 'season') {
      const allKey = `${profile.id}:all`;
      setPlayerMinutes(previous => {
        const next = { ...previous };
        if (minutesRange[0] > 0 || minutesRange[1] < minutesMaximum) next[allKey] = minutesRange;
        else delete next[allKey];
        return next;
      });
      setPlayerFga(previous => {
        const next = { ...previous };
        if (fgaActive) next[allKey] = fgaRange;
        else delete next[allKey];
        return next;
      });
      changeSeason('all');
    }
    else if (id === 'games') setRecentGames('max');
    else if (id === 'line') setLineInput('');
    else if (id === 'location') setLocation('all');
    else if (id === 'h2h') changeH2h(false);
    else if (id === 'minutes') setMinutesRange([0, minutesMaximum]);
    else if (id === 'b2b') setB2bOnly(false);
    else if (id === 'fga') setPlayerFga(previous => ({ ...previous, [minutesKey]: [0, fgaMaximum] }));
  };
  const resetFilters = () => {
    setRecentGames(20);
    setSeason('current');
    setH2h(false);
    setB2bOnly(false);
    setPlayerFga(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith(`${profile.id}:`))));
    setPlayerMinutes(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith(`${profile.id}:`))));
    setLocation('all');
    setLineInput(defaultLine === null ? '' : String(snapLine(defaultLine)));
    setSide('over');
    setSelectedGameId(null);
    setGameDetailsOpen(false);
  };

  return (
    <main className="nba-research-page" data-side={side}>
      <header className="nba-workspace-heading">
        <div><h1><SubjectSilhouette subject="basketball" size={22}/>{overview ? 'Sports research' : 'NBA research'}<span>Player props</span></h1></div>
        <div className="nba-workspace-actions">{overview && <AppLink href="/sports/nba">NBA workspace</AppLink>}<button ref={filtersButton} type="button" aria-expanded={filtersOpen} aria-controls="nba-filters" onClick={() => changeFilters(!filtersOpen)}><SlidersHorizontal size={14}/>Filters</button></div>
      </header>
      <p className="sports-example-notice" role="note"><Info size={14}/>{initialProfile && !selection ? NBA_DEMO_NOTICE : 'NBA schedules, rosters, and game logs from ESPN. Rosters are not confirmed lineups. Sportsbook lines are not connected.'}</p>

      <div className={`nba-desk-grid${filtersOpen ? '' : ' nba-filters-hidden'}`}>
        <NbaPlayerBrowser selected={profile.id} onSelect={selectProfile} onDateChange={() => { setSelection(null); setSeason('current'); setH2h(false); setSelectedGameId(null); setGameDetailsOpen(false); }}/>
        <section className="nba-chart-panel nba-desk-panel" aria-label="Selected player">
          <div className="nba-metric-tabs" role="group" aria-label="Player statistic">{NBA_METRICS.map(item => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => selectMetric(item.id)}>{item.label}</button>)}</div>
          {hasProfile ? <><NbaPlayerSummary profile={profile} metric={metric} games={games} line={line} side={side}/>
          <NbaAppliedFilters filters={appliedFilters} onRemove={removeFilter}/>
          {history.loading ? <div className="nba-history-loading" role="status"><span>Loading {profile.name} game log…{history.progress ? ` Checking seasons ${history.progress.loaded}/${history.progress.total}` : ''}</span><span className="skeleton"/></div> : history.error ? <div className="nba-history-error" role="alert"><p>{history.error}</p><button type="button" onClick={history.reload}>Try again</button></div> : <>
          {history.warning && <div className="nba-history-warning" role="status"><span>{history.warning}</span><button type="button" onClick={history.reload}>Retry seasons</button></div>}
          <div className="nba-chart-heading"><h2>{stat.label} by game{h2h && opponent ? ` vs ${opponent.code}` : ''}</h2><span>{seasonCaption} · {games.length} games{selection ? ' · before tipoff' : ''}</span></div>
          <div className="nba-chart-scroll" role="region" aria-label="Game chart" tabIndex={0}><NbaStatChart name={profile.name} games={games} metric={metric} line={line} variant="workspace" selectedGame={selectedGame?.game} onSelectGame={inspectGame} side={side} onLineChange={value => setLineInput(String(snapLine(value)))}/></div>
          <div className={`nba-game-inspector nba-result-${selectedResult}`} data-outcome={selectedGame ? comparisonOutcome(selectedGame[metric], line, side) : 'neutral'} aria-live="polite">
            {selectedGame ? <><strong>{gameDate(selectedGame.playedOn, true)}</strong><NbaOpponent game={selectedGame}/><span>{selectedGame.minutes} MIN</span><strong className="nba-inspector-value">{selectedGame[metric]} {stat.short}</strong><span className="nba-inspector-result">{RESEARCH_RESULT_LABELS[selectedResult]}{line === null ? '' : ` · ${String(line)} line`}</span><button type="button" aria-expanded={gameDetailsOpen} aria-controls="nba-selected-game" onClick={() => setGameDetailsOpen(!gameDetailsOpen)}>Game details</button></> : <span>Adjust the filters to inspect a game.</span>}
          </div>
          <footer className="nba-chart-legend"><span className="nba-over-count"><i className="nba-legend-above"/>Over line: {summary.above ?? '—'}</span><span className="nba-under-count"><i className="nba-legend-below"/>Under line: {summary.below ?? '—'}</span><span className="nba-push-count"><i className="nba-legend-push"/>On line: {summary.on ?? '—'}</span><small>Hover to preview · click for details</small></footer>
          </>}</> : <div className="nba-choose-player"><SubjectSilhouette subject="players" size={44}/><h2>Choose a player</h2><p>Open a game on the left, then choose a player to load their game log.</p></div>}
        </section>

        <div className={`nba-filter-slot${filtersMoving ? ' nba-filter-moving' : ''}`} aria-hidden={!filtersOpen} inert={!filtersOpen}>
          {hasProfile ? <NbaFilters lineInput={lineInput} onLineChange={setLineInput} window={recentGames} onWindowChange={setRecentGames} season={season} currentSeason={currentSeason} onSeasonChange={changeSeason} h2h={h2h} opponent={opponent} onH2hChange={changeH2h} matchingGames={games.length} availableGames={h2h && opponent ? profile.games.filter(game => game.opponentId === opponent.id).length : profile.games.length} loading={history.loading} minutesRange={minutesRange} maximumMinutes={minutesMaximum} onMinutesChange={setMinutesRange} location={location} onLocationChange={setLocation} side={side} onSideChange={setSide} onReset={resetFilters} context={{ b2bOnly, restAvailable: restContext.available, onB2bChange: setB2bOnly, fgaRange, maximumFga: fgaMaximum, fgaAvailable, onFgaChange: value => setPlayerFga(previous => ({ ...previous, [minutesKey]: normalizeNumberRange(value, fgaMaximum) })) }} onClose={() => { changeFilters(false); filtersButton.current?.focus(); }}/> : <aside id="nba-filters" className="nba-filters nba-desk-panel" aria-label="Research filters"><header className="nba-panel-heading"><h2>Filters</h2></header><p className="nba-empty-search">Choose a player to compare a line and filter their games.</p></aside>}
        </div>
        {hasProfile && !history.loading && !history.error && <div className="nba-secondary-content">
          {gameDetailsOpen && selectedGame && <section id="nba-selected-game" className="nba-selected-game nba-desk-panel" aria-label="Selected game details"><header className="nba-panel-heading"><h2>Selected game</h2><button type="button" aria-label="Close selected game details" onClick={() => setGameDetailsOpen(false)}><X size={14}/></button></header><NbaGameDetails game={selectedGame} name={profile.name} metric={metric} line={line} side={side}/></section>}
          <section className="nba-location-splits nba-desk-panel" aria-label="Home and away comparison">
            <header><h2>Home / away</h2><span>Within current filters</span></header>
            <div>{(['home', 'away'] as const).map(value => {
              const split = researchSummary(games.filter(game => game.location === value), metric, line);
              return <dl key={value}><div><dt>{value === 'home' ? 'Home' : 'Away'}</dt><dd>{split.count} games</dd></div><div><dt>Avg {stat.short}</dt><dd>{split.average?.toFixed(1) ?? '—'}</dd></div><div><dt>Avg MIN</dt><dd>{split.averageMinutes?.toFixed(1) ?? '—'}</dd></div></dl>;
            })}</div>
          </section>
          <NbaGameLog name={profile.name} games={games} metric={metric} line={line} selectedGame={selectedGame} onSelectGame={inspectGame} side={side}/>
        </div>}
      </div>
      <div className="nba-workspace-footer"><span>{BRANDS.sports.name} / NBA research</span><span>{hasProfile ? `${seasonCaption} · ${profile.games.length} recorded games · manual comparison lines` : 'Choose a game and player to begin'}</span></div>
      <SiteFooter brand="sports"/>
    </main>
  );
}
