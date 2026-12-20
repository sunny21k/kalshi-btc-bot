import React from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';

const prices = [82414, 82420, 82404, 82409, 82397, 82403, 82387, 82391, 82371, 82361, 82345, 82352, 82341, 82349, 82343, 82332];
const target = 82400;
const chartX = (minute: number) => 40 + minute / 15 * 780;
const chartY = (price: number) => 30 + (82430 - price) / 110 * 190;

export function MarketWindowDemo() {
  const clip = React.useId();
  const [minute, setMinute] = React.useState(10);
  const [playing, setPlaying] = React.useState(false);
  React.useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setMinute(value => Math.min(15, value + .25)), 150);
    return () => window.clearInterval(timer);
  }, [playing]);
  React.useEffect(() => { if (minute >= 15) setPlaying(false); }, [minute]);
  const index = Math.min(15, Math.floor(minute));
  const difference = prices[index] - target;
  const phase = minute < 8 ? 'Observe prices' : minute < 10 ? 'Check entry rules' : minute < 15 ? 'Paper entry recorded' : 'Market window ended';
  const clock = `${String(Math.floor(minute)).padStart(2, '0')}:${String(Math.round(minute % 1 * 60)).padStart(2, '0')}`;
  return <div className="home-window-demo">
    <div className="home-demo-heading"><span className="home-eyebrow">INTERACTIVE EXAMPLE / NOT LIVE DATA</span><span className="home-demo-instrument">BTC / USD · 15 MIN</span></div>
    <div className="home-window-facts"><div><span>At sample</span><strong>{clock}</strong></div><div><span>BTC vs target</span><strong className={difference >= 0 ? 'money-positive' : 'money-negative'}>{difference >= 0 ? '+' : '−'}${Math.abs(difference).toFixed(2)}</strong></div><p>{phase}</p></div>
    <svg viewBox="0 0 860 265" role="img" aria-label="Illustrative 15-minute BTC market, not live market data" className="home-window-chart">
      <defs><clipPath id={clip}><rect x="40" y="15" width={Math.max(0, chartX(minute) - 40)} height="220"/></clipPath></defs>
      {[30, 90, 150, 210].map(y => <line key={y} x1="40" x2="820" y1={y} y2={y} className="home-window-grid"/>)}
      <rect x={chartX(minute)} y="15" width={820 - chartX(minute)} height="220" className="home-window-future"/>
      <line x1="40" x2="820" y1={chartY(target)} y2={chartY(target)} className="home-window-target"/><text x="47" y={chartY(target) - 8} className="home-window-label">TARGET</text>
      <g clipPath={`url(#${clip})`}>{prices.slice(1).map((close, i) => { const open = prices[i], x = chartX(i + .5), up = close >= open; return <g key={i} className={up ? 'home-window-up' : 'home-window-down'}><line x1={x} x2={x} y1={chartY(Math.max(open, close) + 5)} y2={chartY(Math.min(open, close) - 5)}/><rect x={x - 9} y={Math.min(chartY(open), chartY(close))} width="18" height={Math.max(2, Math.abs(chartY(open) - chartY(close)))}/></g>; })}</g>
      {minute >= 10 && <g className="home-window-entry"><line x1={chartX(10)} x2={chartX(10)} y1="20" y2="234"/><text x={chartX(10) + 8} y="25">PAPER ENTRY</text></g>}
      <line x1={chartX(minute)} x2={chartX(minute)} y1="15" y2="235" className="home-window-cursor"/>
      {[0, 5, 10, 15].map(value => <text key={value} x={chartX(value)} y="255" textAnchor="middle" className="home-window-label">{String(value).padStart(2, '0')}:00</text>)}
    </svg>
    <div className="home-window-controls"><button className="surface-button" type="button" onClick={() => { if (minute >= 15) setMinute(0); setPlaying(value => !value); }}>{playing ? <Pause size={13}/> : <Play size={13}/>} {playing ? 'Pause' : 'Play example'}</button><button className="home-reset" aria-label="Reset example" type="button" onClick={() => { setPlaying(false); setMinute(0); }}><RotateCcw size={14}/></button><input type="range" min="0" max="15" step=".25" value={minute} aria-label="Sample market time" aria-valuetext={`${clock} into the example market`} onChange={event => { setPlaying(false); setMinute(Number(event.target.value)); }}/><output>{clock}</output></div>
    <div className="home-window-stages">{[[0, 'Market opens'], [8, 'Rules checked'], [10, 'Entry recorded'], [15, 'Market closes']].map(([time, name]) => <button key={time} type="button" aria-pressed={minute === time} onClick={() => { setPlaying(false); setMinute(Number(time)); }}><span>{String(time).padStart(2, '0')}:00</span>{name}</button>)}</div>
  </div>;
}
