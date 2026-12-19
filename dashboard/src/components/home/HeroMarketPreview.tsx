import React from 'react';
import { ArrowUpRight, Check, Minus } from 'lucide-react';

const history = [.73, .75, .72, .76, .78, .77, .80, .79, .83, .81, .84, .83, .85];
const chartY = (price: number) => 13 + (.90 - price) / .20 * 135;

export function HeroMarketPreview() {
  const [scenario, setScenario] = React.useState<'filled' | 'unfilled'>('filled');
  const filled = scenario === 'filled', ask = filled ? .85 : .86;
  return <section className="hero-market-preview" aria-label="Interactive trading-interface example">
    <header><div><span className="hero-terminal-mark"/>BTC 15m <span>/ NO</span></div><span>SIMULATED EXAMPLE</span></header>
    <div className="hero-market-strip"><div><span>NO ask</span><strong>{(ask * 100).toFixed(1)}¢</strong></div><div><span>Your limit</span><strong>85.0¢</strong></div><div><span>Time left</span><strong>04:32</strong></div></div>
    <div className="hero-market-layout"><div className="hero-contract-chart"><div className="hero-chart-label"><span>NO contract</span><span>15-second samples</span></div><svg viewBox="0 0 380 180" role="img" aria-label="Simulated contract candles and an 85-cent limit">
      {[.75, .80, .85, .90].map(value => <g key={value}><line x1="33" x2="367" y1={chartY(value)} y2={chartY(value)} className="home-window-grid"/><text x="26" y={chartY(value) + 3} textAnchor="end">{Math.round(value * 100)}</text></g>)}
      {[...history, ask].map((price, i) => { const open = i ? history[i - 1] ?? .85 : .72, x = 45 + i * 23, up = price >= open; return <g key={i} className={up ? 'home-window-up' : 'home-window-down'}><line x1={x} x2={x} y1={chartY(Math.max(price, open) + .007)} y2={chartY(Math.min(price, open) - .007)}/><rect x={x - 5} width="10" y={Math.min(chartY(price), chartY(open))} height={Math.max(2, Math.abs(chartY(price) - chartY(open)))}/></g>; })}
      <line x1="33" x2="367" y1={chartY(.85)} y2={chartY(.85)} className="home-window-target"/><text x="364" y={chartY(.85) - 7} textAnchor="end" className="hero-limit-label">LIMIT 85.0¢</text><text x="33" y="171">10:00</text><text x="175" y="171">10:02</text><text x="336" y="171">10:04</text>
    </svg><div className="hero-market-microcopy">Quoted prices · illustrative data</div></div>
    <div className="hero-order-book"><div>NO asks</div><div className="hero-book-labels"><span>Price</span><span>Size</span></div>{[120, 85, 240, 115].map((size, i) => <div className="hero-book-row" key={i}><i style={{ width: `${size / 240 * 100}%` }}/><span>{((ask + i * .01) * 100).toFixed(1)}</span><span>{size}</span></div>)}<div className="hero-book-divider"/><div className="hero-book-labels"><span>Request</span><span>1</span></div><div className="hero-book-labels"><span>Filled</span><strong>{filled ? '1' : '0'} / 1</strong></div></div></div>
    <div className="hero-execution-note" data-filled={filled}>{filled ? <Check size={14}/> : <Minus size={14}/>}<div><strong>{filled ? 'Matched at the limit' : 'Ask moved above the limit'}</strong><p>{filled ? '1 contract at 85.0¢ in this example.' : 'The ask is 86.0¢. A limit of 85.0¢ cannot match it.'}</p></div><ArrowUpRight size={14}/></div>
    <footer><span>Switch example</span><div role="group" aria-label="Example order outcome"><button type="button" aria-pressed={filled} onClick={() => setScenario('filled')}>Filled</button><button type="button" aria-pressed={!filled} onClick={() => setScenario('unfilled')}>Unfilled</button></div></footer>
  </section>;
}
