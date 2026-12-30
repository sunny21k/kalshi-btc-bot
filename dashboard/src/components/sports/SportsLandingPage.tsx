import { ArrowUpRight } from 'lucide-react';
import { BRANDS } from '../../content/brands';
import { NBA_DEMO_PROFILES } from '../../content/nbaDemo';
import { AppLink } from '../layout/AppLink';
import { BrandMark } from '../layout/BrandMark';
import { SiteFooter } from '../layout/SiteFooter';
import { NbaStatChart } from './NbaStatChart';

export function SportsLandingPage() {
  const example = NBA_DEMO_PROFILES[0];
  return <main className="sports-page"><section className="sports-hero"><div><span className="home-eyebrow">{BRANDS.sports.name.toUpperCase()} / SPORTS RESEARCH</span><h1>Study the player.<br/><em>Understand the line.</em></h1><p>Sports research, starting with NBA betting. Compare player game logs, minutes, and recent performance against a prop line.</p><div className="sports-hero-actions"><AppLink className="sports-primary-link" href="/sports/nba">Open NBA research <ArrowUpRight size={15}/></AppLink><AppLink href="/trading">Switch to trading <ArrowUpRight size={13}/></AppLink></div><span className="sports-data-note">NBA is the first sport. The research workspace currently uses example data.</span></div><section className="sports-player-preview" aria-label="Example NBA research preview"><header><div className="sports-avatar">G</div><div><strong>Example Guard</strong><span>Fictional profile · Points</span></div><span>LAST 10</span></header><div className="sports-preview-line"><span>Example line <strong>24.5</strong></span><span>Game log / points</span></div><NbaStatChart games={example.games} metric="points" line={24.5}/><footer><div className="sports-preview-legend"><span className="nba-over-count"><i className="nba-legend-above"/>Over line</span><span className="nba-under-count"><i className="nba-legend-below"/>Under line</span></div>Illustrative data. Not live NBA statistics or sportsbook odds.</footer></section></section>
      <div className="sports-scope-strip"><BrandMark brand="sports" size={22}/><span>{BRANDS.sports.name}</span><span>Sports research</span><strong>NBA first</strong></div>
      <section className="sports-introduction"><div><span className="home-eyebrow">THE FIRST RESEARCH DESK</span><h2>NBA props,<br/><em>with the game log beside them.</em></h2></div><p>Start with points, rebounds, assists, and threes. Change the comparison line and see which recent games finished over, under, or on it.</p></section>
      <section className="sports-feature-rows" aria-label="NBA research tools">{[
        ['01', 'Compare a prop line', 'Change the line and the stat. Inspect each result instead of relying on one average.'],
        ['02', 'Check playing time', 'Filter the example log by minutes and home or away games. Keep the number of matching games visible.'],
        ['03', 'Read the recent log', 'Switch between the latest five and ten games, then review every box-score value in the table.'],
      ].map(([number,title,text]) => <article key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></article>)}</section>
      <section className="sports-research-link"><div><span className="home-eyebrow">NBA / RESEARCH PREVIEW</span><h2>Try the workspace.</h2><p>Example profiles make the controls usable now. Live player data and betting odds are not connected yet.</p></div><AppLink className="sports-primary-link" href="/sports/nba">Explore NBA research <ArrowUpRight size={16}/></AppLink></section><SiteFooter brand="sports"/></main>;
}
