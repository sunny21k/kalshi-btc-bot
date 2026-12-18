import React from 'react';
import { ArrowUpRight, Check, ChevronRight } from 'lucide-react';
import { AppLink } from '../layout/AppLink';
import { DashboardFooter } from '../layout/DashboardFooter';

const sample = { remaining: '04:32', distance: '−$55.50', ask: '$0.85' };
const ruleRows = [
  { label: 'Time remaining', observed: sample.remaining, required: '≤ 05:00' },
  { label: 'BTC below target', observed: '$55.50', required: '≥ $50.00' },
  { label: 'NO ask', observed: sample.ask, required: '$0.80–0.92' },
];
const activityRows = [
  { time: '13:10:26', event: 'Received market data', status: 'Observed' },
  { time: '13:10:27', event: 'Checked entry rules', status: 'Passed' },
  { time: '13:10:28', event: 'Recorded paper entry', status: 'Simulated' },
];

function WorkspacePreview() {
  const [view, setView] = React.useState<'rules' | 'activity'>('rules');
  return <section className="home-product-preview" aria-label="Interactive product illustration">
    <header><strong>15m NO Only</strong><span>ILLUSTRATION · PAPER MODE</span></header>
    <dl className="home-preview-quotes">
      <div><dt>NO ask</dt><dd>{sample.ask}</dd></div>
      <div><dt>BTC vs target</dt><dd className="money-negative">{sample.distance}</dd></div>
      <div><dt>Time left</dt><dd>{sample.remaining}</dd></div>
    </dl>
    <figure className="home-preview-chart">
      <figcaption><span>BTC versus target</span><span>Sample · 15 min</span></figcaption>
      <svg viewBox="0 0 480 190" role="img" aria-label="Illustrative BTC path and market target, not live market data">
        {[35, 80, 125, 170].map(y => <line key={y} x1="0" x2="480" y1={y} y2={y} className="home-preview-grid"/>)}
        <line x1="0" x2="480" y1="79" y2="79" className="home-preview-target"/>
        <text x="401" y="69">TARGET</text>
        <path d="M0 100 L25 88 L48 108 L72 81 L98 94 L122 59 L146 74 L170 65 L194 87 L218 77 L242 101 L266 93 L290 120 L314 109 L338 135 L362 124 L386 149 L410 137 L434 158 L458 150 L480 161" className="home-preview-path"/>
        <line x1="335" x2="335" y1="132" y2="190" className="home-preview-target"/>
        <rect x="331" y="128" width="8" height="8" className="home-preview-entry"/>
      </svg>
      <div className="home-preview-axis"><span>00:00</span><span>Entry check</span><span>15:00</span></div>
    </figure>
    <div className="home-preview-tabs" role="group" aria-label="Product preview view">
      <button type="button" aria-pressed={view === 'rules'} aria-controls="home-preview-content" onClick={() => setView('rules')}>Entry rules</button>
      <button type="button" aria-pressed={view === 'activity'} aria-controls="home-preview-content" onClick={() => setView('activity')}>Activity</button>
    </div>
    <div className="home-preview-content" id="home-preview-content">
      {view === 'rules' ? <table><caption className="sr-only">Illustrative entry checks</caption><thead><tr><th scope="col">Check</th><th scope="col">Observed</th><th scope="col">Required</th></tr></thead><tbody>{ruleRows.map(row => <tr key={row.label}><th scope="row">{row.label}</th><td>{row.observed}</td><td>{row.required}</td></tr>)}</tbody></table> : <table><caption className="sr-only">Illustrative paper activity</caption><thead><tr><th scope="col">Time</th><th scope="col">Event</th><th scope="col">Status</th></tr></thead><tbody>{activityRows.map(row => <tr key={row.time}><td>{row.time}</td><th scope="row">{row.event}</th><td>{row.status}</td></tr>)}</tbody></table>}
    </div>
    <footer><span><Check size={12} aria-hidden="true"/> Sample paper entry recorded</span><span>No exchange order</span></footer>
  </section>;
}

const features = [
  { number: '01', title: 'Set entry rules', text: 'Choose the time remaining, BTC distance, side, and contract price range.', link: '/bots', label: 'Open bots' },
  { number: '02', title: 'Watch the market', text: 'Follow sampled BTC candles, contract quotes, and bot activity.', link: '/live', label: 'Open live room' },
  { number: '03', title: 'Review each day', text: 'Select a calendar date to inspect trades, unfilled orders, and pending results.', link: '/bots', label: 'Review trades' },
];

export function LandingPage() {
  return <main className="home-page">
    <section className="home-hero">
      <div className="home-hero-copy">
        <div className="home-eyebrow">KALSHI BTC / 15-MINUTE MARKETS</div>
        <h1>Set rules.<br/>Track trades.<br/><em>Review results.</em></h1>
        <p>Configure your BTC bots, test entries on paper, and review fills, fees, and P/L.</p>
        <div className="home-hero-actions"><AppLink className="home-primary-link" href="/bots">Open dashboard <ArrowUpRight size={16}/></AppLink><AppLink className="home-secondary-link" href="/info">Read the guide <ChevronRight size={15}/></AppLink></div>
        <div className="home-hero-caption">Paper and live results stay separate.</div>
      </div>
      <WorkspacePreview/>
    </section>
    <div className="home-feature-strip"><span>15-minute markets</span><span>Saved entry rules</span><span>Recorded order attempts</span><AppLink href="/info/faq">Read the FAQ <ArrowUpRight size={13}/></AppLink></div>
    <section className="home-workflow" aria-labelledby="home-workflow-title">
      <header><span className="home-eyebrow">USE THE WORKSPACE</span><h2 id="home-workflow-title">From entry<br/> to result.</h2><p>Inspect the rule, the order, and the outcome.</p></header>
      <div className="home-feature-list">{features.map(feature => <article key={feature.number}><span className="home-feature-number">{feature.number}</span><div><h3>{feature.title}</h3><p>{feature.text}</p></div><AppLink href={feature.link}>{feature.label}<ArrowUpRight size={14}/></AppLink></article>)}</div>
    </section>
    <section className="home-paper-first" aria-labelledby="home-paper-title">
      <div><span className="home-eyebrow">PAPER / REVIEW / LIVE</span><h2 id="home-paper-title">Test before<br/>placing orders.</h2><p>Run a paper bot and inspect its results. Starting a live bot requires a separate settings review.</p><AppLink className="home-primary-link" href="/bots">Open paper bots<ArrowUpRight size={15}/></AppLink></div>
      <ol className="home-mode-list"><li><span>01 / PAPER</span><h3>Test entries</h3><p>Record simulated trades in a separate ledger.</p></li><li><span>02 / REVIEW</span><h3>Check results</h3><p>Inspect daily P/L, order reasons, and trade replay.</p></li><li><span>03 / LIVE</span><h3>Review settings</h3><p>Live orders use actual fills and fees. Results can differ from paper.</p></li></ol>
    </section>
    <footer className="home-footer"><div><strong>Kalshi BTC</strong><p>Test, monitor, and review BTC trading rules.</p><small>Independent software. Not affiliated with or endorsed by Kalshi. Trading can result in losses.</small></div><nav aria-label="Footer navigation"><AppLink href="/bots">Dashboard</AppLink><AppLink href="/live">Live room</AppLink><AppLink href="/info/faq">FAQ</AppLink></nav></footer>
    <DashboardFooter updated="" showUpdates={false}/>
  </main>;
}
