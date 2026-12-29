import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { BRANDS } from '../../content/brands';
import { AppLink } from '../layout/AppLink';
import { BrandMark } from '../layout/BrandMark';
import { SiteFooter } from '../layout/SiteFooter';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';

export function LandingPage() {
  return <main className="hub-page">
    <section className="hub-hero"><div className="hub-hero-copy"><span className="home-eyebrow">{BRANDS.hub.name.toUpperCase()} / SPORTS + MARKETS</span><h1>Research the game.<br/><em>Read the market.</em></h1><p>A shared home for sports research and trading tools. Choose a workspace to begin.</p><div className="hub-hero-links"><AppLink className="home-primary-link" href="/sports">Explore sports <ArrowUpRight size={15}/></AppLink><AppLink className="home-secondary-link" href="/trading">Explore trading <ArrowUpRight size={15}/></AppLink></div><span className="hub-scope">NBA research first. BTC trading already in the workspace.</span></div><WorkspaceSwitcher/></section>

    <div className="hub-divider"><span>TWO AREAS. ONE STARTING POINT.</span><ArrowDownRight size={17}/><span>Choose what you want to study.</span></div>
    <section className="hub-pathways" aria-label="Research workspaces">
      <article className="hub-pathway hub-pathway-sports"><div className="hub-pathway-number">01</div><div className="hub-pathway-main"><div className="hub-pathway-brand"><BrandMark brand="sports" size={32}/><span>{BRANDS.sports.name}</span><small>Sports research · NBA first</small></div><h2>Start with the player.<br/><em>Inspect the game log.</em></h2><p>An NBA research area for points, rebounds, assists, threes, and minutes. Compare recent games against a line.</p><div className="hub-subjects"><span>NBA</span><span>Player research</span><span>Compare prop lines</span></div><AppLink href="/sports" className="hub-pathway-link">Enter {BRANDS.sports.name} <ArrowUpRight size={16}/></AppLink></div><aside><span className="home-eyebrow">THE RESEARCH</span><dl><div><dt>Performance</dt><dd>Game-by-game stats</dd></div><div><dt>Context</dt><dd>Minutes & recent form</dd></div><div><dt>Comparison</dt><dd>Over, under, or on a line</dd></div></dl><p>Browse the day’s games and rosters, then inspect recorded NBA game logs. Sportsbook lines are not connected.</p></aside></article>
      <article className="hub-pathway hub-pathway-trading"><div className="hub-pathway-number">02</div><div className="hub-pathway-main"><div className="hub-pathway-brand"><BrandMark brand="trading" size={32}/><span>{BRANDS.trading.name}</span><small>Market research & trading</small></div><h2>Follow the market.<br/><em>Review every order.</em></h2><p>A separate home for BTC market research, paper bots, live orders, replay, and performance.</p><div className="hub-subjects"><span>BTC 15m</span><span>Paper & live</span><span>Saved trade history</span></div><AppLink href="/trading" className="hub-pathway-link">Enter {BRANDS.trading.name} <ArrowUpRight size={16}/></AppLink></div><aside><span className="home-eyebrow">THE WORKSPACE</span><dl><div><dt>Research</dt><dd>Sampled market replay</dd></div><div><dt>Execution</dt><dd>Rules, fills & fees</dd></div><div><dt>Review</dt><dd>Daily P/L & trade details</dd></div></dl><AppLink href="/trading/bots">Open existing bots <ArrowUpRight size={13}/></AppLink></aside></article>
    </section>

    <section className="hub-principles"><span className="home-eyebrow">A COMMON APPROACH</span><h2>Keep the evidence<br/><em>close to the decision.</em></h2><div><p>Research a player or inspect a market. Keep the source, the comparison, and the result visible.</p><p>Sports research and trading have their own pages, names, and tools. Move between them from the header.</p></div></section>
    <SiteFooter/>
  </main>;
}
