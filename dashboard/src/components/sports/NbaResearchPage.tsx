import React from 'react';
import { BRANDS } from '../../content/brands';
import { ArrowLeft, Search } from 'lucide-react';
import { NBA_DEMO_NOTICE, NBA_DEMO_PROFILES, NBA_METRICS } from '../../content/nbaDemo';
import { compareResearchLine, parseResearchLine, researchGames, researchSummary, RESEARCH_RESULT_LABELS } from '../../lib/nbaResearch';
import type { NbaMetric, NbaProfile } from '../../types/sports';
import { AppLink } from '../layout/AppLink';
import { SiteFooter } from '../layout/SiteFooter';
import { NbaStatChart } from './NbaStatChart';

export function NbaResearchPage() {
  const [profile, setProfile] = React.useState(NBA_DEMO_PROFILES[0]);
  const [query, setQuery] = React.useState('');
  const [metric, setMetric] = React.useState<NbaMetric>('points');
  const [window, setWindow] = React.useState(10);
  const [lineInput, setLineInput] = React.useState(String(profile.lines.points));
  const [minimumMinutes, setMinimumMinutes] = React.useState(0);
  const [location, setLocation] = React.useState('all');
  const line = parseResearchLine(lineInput);
  const games = researchGames(profile.games, window, minimumMinutes, location);
  const summary = researchSummary(games, metric, line);
  const label = NBA_METRICS.find(item => item.id === metric)!.label;
  const profiles = NBA_DEMO_PROFILES.filter(item => `${item.name} ${item.role}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selectProfile = (value: NbaProfile) => { setProfile(value); setLineInput(String(value.lines[metric])); };
  const selectMetric = (value: NbaMetric) => { setMetric(value); setLineInput(String(profile.lines[value])); };
  return <main className="nba-research-page"><div className="nba-page-heading"><div><AppLink className="sports-back-link" href="/sports"><ArrowLeft size={13}/>Sports research</AppLink><h1>NBA research</h1></div><span>{BRANDS.sports.name.toUpperCase()} / NBA</span></div>
    <p className="sports-example-notice" role="note">{NBA_DEMO_NOTICE}</p>
    <div className="nba-research-layout"><aside className="nba-profile-sidebar" aria-label="Example player profiles"><label className="nba-profile-search"><Search size={14}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search examples" aria-label="Search example player profiles"/></label><span className="nba-sidebar-heading">EXAMPLE PROFILES</span>{profiles.map(item => <button type="button" className="nba-profile-button" key={item.id} aria-pressed={profile.id === item.id} onClick={() => selectProfile(item)}><span>{item.initials}</span><div><strong>{item.name}</strong><small>{item.role} · fictional</small></div></button>)}{!profiles.length && <p className="nba-empty-search">No example profiles match this search.</p>}<p className="nba-sidebar-note">Live NBA players, matchups, and bookmaker odds will use a separate data feed.</p></aside>
    <section className="nba-research-content" aria-label="Selected example profile"><header className="nba-selected-player"><div className="sports-avatar">{profile.initials}</div><div><h2>{profile.name}</h2><p>{profile.role} · illustrative game log</p></div><span>EXAMPLE DATA</span></header>
      <div className="nba-research-controls"><div className="nba-stat-tabs" role="group" aria-label="Player statistic">{NBA_METRICS.map(item => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => selectMetric(item.id)}>{item.label}</button>)}</div><div className="nba-game-window" role="group" aria-label="Recent games">{[5,10].map(value => <button type="button" key={value} aria-pressed={window === value} onClick={() => setWindow(value)}>Last {value}</button>)}</div></div>
      <div className="nba-filter-row"><label>Example line<input type="number" min="0" max="200" step=".5" value={lineInput} aria-invalid={line === null} onChange={event => setLineInput(event.target.value)}/></label><label>Minimum minutes<select value={minimumMinutes} onChange={event => setMinimumMinutes(Number(event.target.value))}>{[0,20,30,35].map(value => <option key={value} value={value}>{value ? `${value}+ min` : 'Any minutes'}</option>)}</select></label><label>Location<select value={location} onChange={event => setLocation(event.target.value)}><option value="all">Home & away</option><option value="home">Home</option><option value="away">Away</option></select></label><button type="button" className="nba-reset-filters" onClick={() => { setWindow(10); setMinimumMinutes(0); setLocation('all'); setLineInput(String(profile.lines[metric])); }}>Reset filters</button></div>
      {line === null && <p className="nba-input-help" role="status">Enter an example line between 0 and 200 to compare results.</p>}
      <dl className="nba-summary"><div><dt>Matching games</dt><dd>{summary.count}</dd></div><div><dt>Average {label.toLowerCase()}</dt><dd>{summary.average?.toFixed(1) ?? '—'}</dd></div><div><dt>Average minutes</dt><dd>{summary.averageMinutes?.toFixed(1) ?? '—'}</dd></div><div><dt>Over example line</dt><dd className="nba-over-count">{summary.above === null || !summary.count ? '—' : `${summary.above} / ${summary.count}`}</dd></div></dl>
      <section className="nba-game-chart"><div><h3>{label} by game</h3><span>Oldest → newest · {games.length} of last {window} games</span></div><NbaStatChart games={games} metric={metric} line={line}/><footer><span className="nba-over-count"><i className="nba-legend-above"/>Over line: {summary.above ?? '—'}</span><span className="nba-under-count"><i className="nba-legend-below"/>Under line: {summary.below ?? '—'}</span><span className="nba-push-count"><i className="nba-legend-push"/>On line: {summary.on ?? '—'}</span></footer></section>
      <section className="nba-log">
        <header><h3>Example game log</h3><p>Results exactly on the selected line are counted separately.</p></header>
        <div className="nba-log-scroll" role="region" aria-label="Example game statistics" tabIndex={0}>
          <table>
            <caption className="sr-only">{profile.name} example game log</caption>
            <thead><tr><th>Game</th><th>Location</th><th>MIN</th>{NBA_METRICS.map(item => <th key={item.id} className={metric === item.id ? 'nba-current-stat' : ''}>{item.short}</th>)}<th>Compared with line</th></tr></thead>
            <tbody>
              {games.slice().reverse().map(game => {
                const result = compareResearchLine(game[metric], line);
                return (
                  <tr key={game.game} className={`nba-result-${result}`}>
                    <th>Game {game.game}</th>
                    <td>{game.location === 'home' ? 'Home' : 'Away'}</td>
                    <td>{game.minutes}</td>
                    {NBA_METRICS.map(item => <td key={item.id} className={metric === item.id ? 'nba-current-stat' : ''}>{game[item.id]}</td>)}
                    <td className="nba-line-result"><span className="nba-result-label">{RESEARCH_RESULT_LABELS[result]}</span></td>
                  </tr>
                );
              })}
              {!games.length && <tr><td colSpan={8}>No example games match. Try lowering the minutes filter or changing location.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </section></div><SiteFooter brand="sports"/></main>;
}
