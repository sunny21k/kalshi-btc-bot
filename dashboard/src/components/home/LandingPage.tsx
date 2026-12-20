import { ArrowDown, ArrowUpRight, Plus } from 'lucide-react';
import { AppLink } from '../layout/AppLink';
import { DashboardFooter } from '../layout/DashboardFooter';
import { LogoMark } from '../layout/LogoMark';
import { MarketWindowDemo } from './MarketWindowDemo';
import { RuleWorkbench } from './RuleWorkbench';
import { DayLedgerDemo } from './DayLedgerDemo';

const questions = [
  { question: 'Does opening the dashboard start a bot?', answer: 'No. Choose a bot, review its settings, and start it from the workspace. Live starts ask for confirmation.' },
  { question: 'What can I inspect after an order?', answer: 'Open its trade details to check the recorded entry reason, requested and filled quantities, fees, and result. Replay uses saved price observations; gaps stay visible.' },
  { question: 'Can paper and live results differ?', answer: 'Yes. Live orders depend on available contracts, actual fills, and fees. Paper trades are simulated and use separate ledgers.' },
];

export function LandingPage() {
  const openExample = () => document.getElementById('home-replay')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  return <main className="home-page">
    <section className="home-hero">
      <div className="home-hero-copy">
        <div className="home-eyebrow"><span className="home-edition-mark"/> KALSHI BTC / A TRADING WORKSPACE</div>
        <h1>Review the trade.<br/><em>Replay the window.</em></h1>
        <p>Test entry rules, follow the market, and inspect each order from decision to settlement.</p>
        <div className="home-hero-actions"><AppLink className="home-primary-link" href="/bots">Open dashboard <ArrowUpRight size={16}/></AppLink><button className="home-secondary-link" type="button" onClick={openExample}>Try the replay <ArrowDown size={14}/></button></div>
        <div className="home-hero-caption">15-minute BTC markets. Separate paper and live results.</div>
      </div>
      <figure className="home-hero-art"><img src="/images/market-study.png" alt="A paper candlestick study with graphite guides and a metal ruler" width="1536" height="1024" fetchPriority="high" decoding="async"/><figcaption><span>MARKET STUDY / 01</span><span>Observe. Compare. Review.</span></figcaption><div className="home-art-seal" aria-hidden="true"><LogoMark size={30}/><span>BTC<br/>15 MIN</span></div></figure>
    </section>
    <div className="home-index"><span>THE WORKSPACE</span><AppLink href="/bots">Configure bots <ArrowUpRight size={12}/></AppLink><AppLink href="/live">Watch BTC <ArrowUpRight size={12}/></AppLink><AppLink href="/info">Read the guide <ArrowUpRight size={12}/></AppLink></div>

    <section className="home-replay-section" id="home-replay" aria-labelledby="home-replay-title">
      <div className="home-section-intro"><span className="home-eyebrow">01 / REPLAY THE WINDOW</span><h2 id="home-replay-title">An entry is a moment.<br/><em>The market keeps moving.</em></h2><p>Move through a sample market below. In the workspace, replay shows the observations saved around your own trades.</p></div>
      <MarketWindowDemo/>
      <div className="home-section-footnote"><span>Play, scrub, or jump between events.</span><AppLink href="/info/faq">How recorded replay works <ArrowUpRight size={13}/></AppLink></div>
    </section>

    <section className="home-rules-section" aria-labelledby="home-rules-title">
      <div className="home-side-note"><span className="home-eyebrow">02 / DEFINE THE ENTRY</span><h2 id="home-rules-title">Give the bot<br/><em>specific rules.</em></h2><p>Set a time window, BTC distance, side, and price range. Review the observed values beside the required ones.</p><p className="home-small-note">Try moving the example ask. The price check updates without changing a bot.</p><AppLink className="home-text-link" href="/bots">Configure a bot <ArrowUpRight size={14}/></AppLink></div>
      <RuleWorkbench/>
    </section>

    <section className="home-ledger-section" aria-labelledby="home-ledger-title">
      <div className="home-ledger-intro"><div><span className="home-eyebrow">03 / OPEN THE LEDGER</span><h2 id="home-ledger-title">A day of trades.<br/><em>Every order included.</em></h2></div><p>Go from a calendar date to its entries, unfilled attempts, and pending results. Open a trade to inspect the recorded details.</p></div>
      <DayLedgerDemo/>
      <div className="home-ledger-key"><span><i className="home-key-fill"/>Settled results</span><span><i/>Unfilled orders</span><span><i className="home-key-pending"/>Pending outcomes</span><AppLink href="/bots">Open your ledger <ArrowUpRight size={13}/></AppLink></div>
    </section>

    <section className="home-notebook" aria-labelledby="home-notebook-title">
      <div className="home-notebook-title"><span className="home-eyebrow">PAPER → REVIEW → LIVE</span><h2 id="home-notebook-title">Test the process<br/><em>before placing orders.</em></h2><AppLink className="home-primary-link" href="/bots">Open paper bots <ArrowUpRight size={15}/></AppLink></div>
      <div className="home-notebook-steps"><article><span>01</span><div><h3>Run a paper bot</h3><p>Record simulated entries in a separate ledger.</p></div></article><article><span>02</span><div><h3>Inspect the record</h3><p>Check skipped signals, order reasons, daily P/L, and replay.</p></div></article><article><span>03</span><div><h3>Review live settings</h3><p>Live orders use real money. Actual fills and fees can change the result.</p></div></article></div>
    </section>

    <section className="home-questions" aria-labelledby="home-questions-title"><div><span className="home-eyebrow">BEFORE YOU START</span><h2 id="home-questions-title">A few details.</h2><AppLink className="home-text-link" href="/info/faq">Read all questions <ArrowUpRight size={13}/></AppLink></div><div>{questions.map(item => <details key={item.question}><summary>{item.question}<Plus size={15}/></summary><p>{item.answer}</p></details>)}</div></section>
    <footer className="home-footer"><div><div className="home-footer-brand"><LogoMark size={34}/><strong>Kalshi BTC</strong></div><p>Test, monitor, and review BTC trading rules.</p><small>Independent software. Not affiliated with or endorsed by Kalshi. Trading can result in losses.</small></div><nav aria-label="Footer navigation"><AppLink href="/bots">Dashboard</AppLink><AppLink href="/live">Live room</AppLink><AppLink href="/info/faq">FAQ</AppLink></nav></footer>
    <DashboardFooter updated="" showUpdates={false}/>
  </main>;
}
