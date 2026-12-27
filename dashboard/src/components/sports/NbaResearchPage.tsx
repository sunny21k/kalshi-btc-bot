import React from 'react';
import { Info, SlidersHorizontal, X } from 'lucide-react';
import { BRANDS } from '../../content/brands';
import { NBA_DEMO_NOTICE, NBA_DEMO_PROFILES, NBA_METRICS } from '../../content/nbaDemo';
import { compareResearchLine, comparisonOutcome, parseResearchLine, researchGames, researchSummary, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import { snapLine } from '../../lib/lineDrag';
import { maximumMinutes, normalizeMinutesRange } from '../../lib/minutesRange';
import { gameDate } from '../../lib/nbaGameDetails';
import type { MinutesRange, NbaMetric, NbaProfile } from '../../types/sports';
import { AppLink } from '../layout/AppLink';
import { SiteFooter } from '../layout/SiteFooter';
import { SubjectImage } from '../ui/SubjectImage';
import { NbaFilters } from './NbaFilters';
import { NbaGameLog } from './NbaGameLog';
import { NbaGameDetails } from './NbaGameDetails';
import { NbaOpponent } from './NbaOpponent';
import { NbaPlayerBrowser } from './NbaPlayerBrowser';
import { NbaPlayerSummary } from './NbaPlayerSummary';
import { NbaStatChart } from './NbaStatChart';

export function NbaResearchPage({ overview = false }: { overview?: boolean }) {
  const [profile, setProfile] = React.useState(NBA_DEMO_PROFILES[0]);
  const [metric, setMetric] = React.useState<NbaMetric>('points');
  const [recentGames, setRecentGames] = React.useState(10);
  const [lineOverrides, setLineOverrides] = React.useState<Record<string, string>>({});
  const [playerMinutes, setPlayerMinutes] = React.useState<Record<string, MinutesRange>>({});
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
  const getLine = (item: NbaProfile) => lineOverrides[`${item.id}:${metric}`] ?? String(snapLine(item.lines[metric]));
  const lineInput = getLine(profile);
  const setLineInput = (value: string) => setLineOverrides(previous => ({ ...previous, [lineKey]: value }));
  const line = parseResearchLine(lineInput);
  const minutesMaximum = maximumMinutes(profile.games);
  const minutesRange = normalizeMinutesRange(playerMinutes[profile.id] ?? [0, minutesMaximum], minutesMaximum);
  const setMinutesRange = (value: MinutesRange) => setPlayerMinutes(previous => ({ ...previous, [profile.id]: normalizeMinutesRange(value, minutesMaximum) }));
  const games = researchGames(profile.games, recentGames, minutesRange, location);
  const summary = researchSummary(games, metric, line);
  const stat = NBA_METRICS.find(item => item.id === metric)!;
  const selectedGame = games.find(game => game.game === selectedGameId) ?? games[games.length - 1] ?? null;
  const selectedResult = selectedGame ? compareResearchLine(selectedGame[metric], line) : 'neutral';

  const selectProfile = (value: NbaProfile) => {
    if (value.id === profile.id) return;
    setProfile(value);
    setSelectedGameId(null);
    setGameDetailsOpen(false);
  };
  const changeProfileLine = (item: NbaProfile, value: number) => {
    selectProfile(item);
    setLineOverrides(previous => ({ ...previous, [`${item.id}:${metric}`]: String(snapLine(value)) }));
  };
  const selectMetric = (value: NbaMetric) => {
    setMetric(value);
  };
  const resetFilters = () => {
    setRecentGames(10);
    setMinutesRange([0, minutesMaximum]);
    setLocation('all');
    setLineInput(String(snapLine(profile.lines[metric])));
    setSide('over');
    setSelectedGameId(null);
    setGameDetailsOpen(false);
  };

  return (
    <main className="nba-research-page" data-side={side}>
      <header className="nba-workspace-heading">
        <div><span className="nba-workspace-kicker">SPORTS RESEARCH / NBA</span><h1><SubjectImage subject="basketball" size={22}/>{overview ? 'Sports research' : 'NBA research'}<span>Player props</span></h1></div>
        <div className="nba-workspace-actions"><span className="nba-league-label">NBA</span>{overview && <AppLink href="/sports/nba">NBA workspace</AppLink>}<button ref={filtersButton} type="button" aria-expanded={filtersOpen} aria-controls="nba-filters" onClick={() => changeFilters(!filtersOpen)}><SlidersHorizontal size={14}/>Filters</button></div>
      </header>
      <p className="sports-example-notice" role="note"><Info size={14}/>{NBA_DEMO_NOTICE}</p>

      <div className={`nba-desk-grid${filtersOpen ? '' : ' nba-filters-hidden'}`}>
        <NbaPlayerBrowser profiles={NBA_DEMO_PROFILES} selected={profile} metric={metric} onSelect={selectProfile} getLine={getLine} onLineChange={changeProfileLine}/>
        <section className="nba-chart-panel nba-desk-panel" aria-label="Selected example profile">
          <div className="nba-metric-tabs" role="group" aria-label="Player statistic">{NBA_METRICS.map(item => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => selectMetric(item.id)}>{item.label}</button>)}</div>
          <NbaPlayerSummary profile={profile} metric={metric} games={games} line={line} side={side}/>
          <div className="nba-chart-heading"><h2>{stat.label} by game</h2><span>{games.length} of last {recentGames} games · oldest → newest</span></div>
          <div className="nba-chart-scroll" role="region" aria-label="Game chart" tabIndex={0}><NbaStatChart name={profile.name} games={games} metric={metric} line={line} variant="workspace" selectedGame={selectedGame?.game} onSelectGame={inspectGame} side={side} onLineChange={value => setLineInput(String(snapLine(value)))}/></div>
          <div className={`nba-game-inspector nba-result-${selectedResult}`} data-outcome={selectedGame ? comparisonOutcome(selectedGame[metric], line, side) : 'neutral'} aria-live="polite">
            {selectedGame ? <><strong>{gameDate(selectedGame.playedOn, true)}</strong><NbaOpponent game={selectedGame}/><span>{selectedGame.minutes} MIN</span><strong className="nba-inspector-value">{selectedGame[metric]} {stat.short}</strong><span className="nba-inspector-result">{RESEARCH_RESULT_LABELS[selectedResult]}{line === null ? '' : ` · ${String(line)} line`}</span><button type="button" aria-expanded={gameDetailsOpen} aria-controls="nba-selected-game" onClick={() => setGameDetailsOpen(!gameDetailsOpen)}>Game details</button></> : <span>Adjust the filters to inspect a game.</span>}
          </div>
          <footer className="nba-chart-legend"><span className="nba-over-count"><i className="nba-legend-above"/>Over line: {summary.above ?? '—'}</span><span className="nba-under-count"><i className="nba-legend-below"/>Under line: {summary.below ?? '—'}</span><span className="nba-push-count"><i className="nba-legend-push"/>On line: {summary.on ?? '—'}</span><small>Hover to preview · click for details</small></footer>
        </section>

        <div className={`nba-filter-slot${filtersMoving ? ' nba-filter-moving' : ''}`} aria-hidden={!filtersOpen} inert={!filtersOpen}>
          <NbaFilters lineInput={lineInput} onLineChange={setLineInput} window={recentGames} onWindowChange={setRecentGames} minutesRange={minutesRange} maximumMinutes={minutesMaximum} onMinutesChange={setMinutesRange} location={location} onLocationChange={setLocation} side={side} onSideChange={setSide} onReset={resetFilters} onClose={() => { changeFilters(false); filtersButton.current?.focus(); }}/>
        </div>
        <div className="nba-secondary-content">
          {gameDetailsOpen && selectedGame && <section id="nba-selected-game" className="nba-selected-game nba-desk-panel" aria-label="Selected game details"><header className="nba-panel-heading"><h2>Selected game</h2><button type="button" aria-label="Close selected game details" onClick={() => setGameDetailsOpen(false)}><X size={14}/></button></header><NbaGameDetails game={selectedGame} name={profile.name} metric={metric} line={line} side={side}/></section>}
          <section className="nba-location-splits nba-desk-panel" aria-label="Home and away comparison">
            <header><h2>Home / away</h2><span>Within current filters</span></header>
            <div>{(['home', 'away'] as const).map(value => {
              const split = researchSummary(games.filter(game => game.location === value), metric, line);
              return <dl key={value}><div><dt>{value === 'home' ? 'Home' : 'Away'}</dt><dd>{split.count} games</dd></div><div><dt>Avg {stat.short}</dt><dd>{split.average?.toFixed(1) ?? '—'}</dd></div><div><dt>Avg MIN</dt><dd>{split.averageMinutes?.toFixed(1) ?? '—'}</dd></div></dl>;
            })}</div>
          </section>
          <NbaGameLog name={profile.name} games={games} metric={metric} line={line} selectedGame={selectedGame} onSelectGame={inspectGame} side={side}/>
        </div>
      </div>
      <div className="nba-workspace-footer"><span>{BRANDS.sports.name} / NBA research</span><span>NBA betting research preview · {profile.games.length} available example games per profile</span></div>
      <SiteFooter brand="sports"/>
    </main>
  );
}
