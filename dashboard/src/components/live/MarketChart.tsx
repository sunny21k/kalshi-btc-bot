import React from 'react';
import type { LiveRoomData, RoomTrade } from '../../types/liveRoom';
import { roomCandles, roomClock, roomMoney, roomQuotePath, roomTradeMarkers } from '../../lib/liveRoom';

type View = 'btc' | 'YES' | 'NO';
export function MarketChart({ data, now, trades, onTrade }: { data: LiveRoomData | null; now: number; trades: RoomTrade[]; onTrade: (trade: RoomTrade) => void }) {
  const [view, setView] = React.useState<View>('btc');
  const [interval, setInterval] = React.useState(15);
  const [hover, setHover] = React.useState<number | null>(null);
  const svg = React.useRef<SVGSVGElement>(null);
  const [width, setWidth] = React.useState(960);
  React.useEffect(() => {
    if (!svg.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => {
      const observed = entries[0]?.contentRect.width;
      if (observed > 0) setWidth(Math.max(520, Math.min(1200, observed)));
    });
    observer.observe(svg.current);
    return () => observer.disconnect();
  }, []);
  const clip = React.useId();
  const market = data?.market;
  const start = market?.openAt ?? now - 900000, end = market?.closeAt ?? now;
  const candles = roomCandles(data?.points ?? [], interval, start, end, Math.min(now, end));
  const selected = candles.find(candle => candle.time === hover) ?? candles[candles.length - 1];
  const height = 380, left = 18, right = 90, top = 30, bottom = 46;
  const target = market?.targetPrice ?? null;
  const values = candles.flatMap(candle => [candle.high, candle.low]);
  if (target !== null && values.length) values.push(target);
  const min = values.length ? Math.min(...values) : 0, max = values.length ? Math.max(...values) : 1;
  const padding = Math.max((max - min) * .12, 1);
  const low = view === 'btc' ? min - padding : 0, high = view === 'btc' ? max + padding : 1;
  const x = (time: number) => left + (time - start) / (end - start || 1) * (width - left - right);
  const y = (price: number) => top + (high - price) / (high - low) * (height - top - bottom);
  const bodyWidth = Math.max(2, interval * 1000 / (end - start || 1) * (width - left - right) * .65);
  const points = (data?.points ?? []).filter(point => point.time >= start && point.time <= end);
  const bidField = view === 'NO' ? 'noBid' : 'yesBid', askField = view === 'NO' ? 'noAsk' : 'yesAsk';
  const quotePresent = points.some(point => point[bidField] !== null || point[askField] !== null);
  const visibleTrades = roomTradeMarkers(trades).filter(marker => marker.time >= start && marker.time <= Math.min(now, end)).slice(0, 35);
  return <section className="room-chart room-panel" aria-label="Live market chart">
    <header className="room-chart-toolbar"><div className="room-tabs" aria-label="Chart instrument">{(['btc', 'YES', 'NO'] as const).map(value => <button type="button" key={value} aria-pressed={view === value} onClick={() => { setView(value); setHover(null); }}>{value === 'btc' ? 'BTC / USD' : `${value} contract`}</button>)}</div>
      {view === 'btc' ? <div className="room-intervals" aria-label="Candle interval">{[5, 15, 60].map(value => <button type="button" key={value} aria-pressed={interval === value} onClick={() => setInterval(value)}>{value === 60 ? '1m' : `${value}s`}</button>)}</div> : <span className="room-quote-legend"><i />Bid <i />Ask</span>}
    </header>
    <div className="room-chart-caption"><strong>{view === 'btc' ? 'Coinbase BTC-USD' : `${view} · quoted bid / ask`}</strong><span>{view === 'btc' && selected ? `O ${selected.open.toFixed(2)}   H ${selected.high.toFixed(2)}   L ${selected.low.toFixed(2)}   C ${selected.close.toFixed(2)}` : view === 'btc' ? 'Waiting for a BTC sample' : 'Quotes show prices offered, not executed trades'}</span></div>
    <svg ref={svg} viewBox={`0 0 ${width} ${height}`} className="room-market-chart" role="img" aria-label={view === 'btc' ? `Live sampled BTC ${interval}-second candles with market target and bot trade markers` : `Live ${view} contract bid and ask chart`}>
      <defs><clipPath id={clip}><rect x={left} y={top} width={width - left - right} height={height - top - bottom} /></clipPath></defs>
      {[0, 1, 2, 3, 4].map(index => { const value = low + (high - low) * index / 4; return <g key={index}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="room-grid" /><text x={width - right + 12} y={y(value) + 4} className="room-axis">{view === 'btc' ? values.length ? value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '--' : `${(value * 100).toFixed(0)}¢`}</text></g>; })}
      <g clipPath={`url(#${clip})`}>
        {now < end && <rect x={x(Math.max(now, start))} y={top} width={Math.max(0, x(end) - x(Math.max(now, start)))} height={height - top - bottom} className="room-future" />}
        {view === 'btc' && target !== null && values.length > 0 && <g><line x1={left} x2={width - right} y1={y(target)} y2={y(target)} className="room-target" /><text x={left + 8} y={y(target) - 7} className="room-target-label">TARGET {roomMoney(target)}</text></g>}
        {view === 'btc' ? candles.map(candle => { const center = x(candle.time + interval * 500); return <g key={candle.time} className={candle.close >= candle.open ? 'room-candle-up' : 'room-candle-down'} onMouseEnter={() => setHover(candle.time)} onMouseLeave={() => setHover(null)}>
          <title>{`${roomClock(candle.time)} New York · O ${candle.open} H ${candle.high} L ${candle.low} C ${candle.close} · ${candle.count} sampled prices`}</title><line x1={center} x2={center} y1={y(candle.high)} y2={y(candle.low)} /><rect rx={1.5} x={center - bodyWidth / 2} width={bodyWidth} y={Math.min(y(candle.open), y(candle.close))} height={Math.max(1.8, Math.abs(y(candle.open) - y(candle.close)))} />
        </g>; }) : <><path d={roomQuotePath(points, bidField, Math.min(now, end), x, y)} className="room-bid-line" /><path d={roomQuotePath(points, askField, Math.min(now, end), x, y)} className="room-ask-line" /></>}
        {visibleTrades.map((marker, index) => {
          const { item, filled, time: at, exit } = marker;
          const row = item.row, center = x(at);
          const markerPrice = view === 'btc' ? marker.btcPrice : row.side === view ? marker.contractPrice : null;
          const markerY = markerPrice === null ? height - bottom - 15 - index % 3 * 19 : Math.max(top + 13, Math.min(height - bottom - 14, y(markerPrice)));
          const nearby = visibleTrades.slice(0, index).filter(previous => Math.abs(x(previous.time) - center) < 50).length;
          const labelY = Math.max(top + 10, markerY - 10 - nearby % 3 * 14);
          const label = `${item.mode === 'paper' ? 'Paper' : 'Live'} ${exit ? 'exit' : filled ? 'entry' : 'order attempt'} · ${row.side} · ${row.fill_status || row.event || 'recorded'} · ${roomClock(at)} New York`;
          return <g key={`${item.botId}-${row.trade_id}-${exit ? 'exit' : 'entry'}`} tabIndex={0} role="button" aria-label={`Open ${label}`} className={`room-trade-marker ${row.side === 'NO' ? 'room-marker-no' : 'room-marker-yes'} ${filled ? 'room-marker-filled' : ''}`} onClick={() => onTrade(item)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onTrade(item); } }}>
            <title>{`${label}${item.mode === 'live' ? ' · marker uses order-attempt time, not exact fill time' : ''}`}</title><line x1={center} x2={center} y1={markerY + 7} y2={height - bottom} className="room-marker-guide" />{item.mode === 'paper' ? <path d={`M${center},${markerY - 6} L${center + 6},${markerY} L${center},${markerY + 6} L${center - 6},${markerY} Z`} /> : <circle cx={center} cy={markerY} r={6} />}{index < 8 && <text x={center + 10} y={labelY}>{item.mode === 'paper' ? 'Paper' : 'Live'} {exit ? 'SELL' : filled ? row.side : 'ORDER'}</text>}
          </g>;
        })}
        {now >= start && now <= end && <line x1={x(now)} x2={x(now)} y1={top} y2={height - bottom} className="room-now-line" />}
        {view === 'btc' && candles.length > 0 && <g aria-label="Latest sampled BTC close"><line x1={left} x2={width - right} y1={y(candles[candles.length - 1].close)} y2={y(candles[candles.length - 1].close)} className="room-last-price" /><circle cx={x(candles[candles.length - 1].time + interval * 500)} cy={y(candles[candles.length - 1].close)} r={4} className="room-last-price-dot" /></g>}
      </g>
      {Array.from({ length: 6 }, (_, index) => { const at = start + (end - start) * index / 5; return <text key={index} x={x(at)} y={height - 13} className="room-axis" textAnchor={index === 0 ? 'start' : index === 5 ? 'end' : 'middle'}>{roomClock(at).slice(0, 5)}</text>; })}
      {(view === 'btc' ? !candles.length : !quotePresent) && <text x={width / 2} y={height / 2} textAnchor="middle" className="room-axis">{view === 'btc' ? 'Collecting BTC prices for this market…' : 'Collecting live contract quotes…'}</text>}
    </svg>
    <footer className="room-chart-footer"><span>Sampled prices · gaps stay empty · New York time</span><span><i className="room-marker-key" />Live fill <i className="room-marker-key room-marker-key-paper" />Paper <i className="room-marker-key room-marker-key-hollow" />Order attempt</span></footer>
  </section>;
}
