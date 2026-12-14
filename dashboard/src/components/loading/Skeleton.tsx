import type { CSSProperties } from 'react';
import { Bitcoin, Radio } from 'lucide-react';

export function Skeleton({ width = '100%', height = 12, className = '' }: { width?: CSSProperties['width']; height?: number; className?: string }) {
  return <span aria-hidden="true" className={`skeleton ${className}`} style={{ width, height }} />;
}

export function ChartSkeleton({ label = 'Loading performance' }: { label?: string }) {
  return <section className="loading-chart" role="status" aria-label={label} aria-busy="true">
    <span className="sr-only">{label}</span>
    <div className="loading-heading"><div><Skeleton width={110} /><Skeleton width={170} height={30} /></div><Skeleton width={145} height={28} /></div>
    <div className="loading-chart-grid"><div className="loading-plot"><Skeleton height={205} /></div><div className="loading-calendar"><Skeleton width="65%" height={17} /><div>{Array.from({ length: 35 }, (_, index) => <Skeleton key={index} height={25} />)}</div></div></div>
    <div className="loading-stat-row">{[0, 1, 2, 3].map(index => <div key={index}><Skeleton width="55%" /><Skeleton width="75%" height={22} /></div>)}</div>
  </section>;
}

export function TableSkeleton({ label = 'Loading trades', rows = 5 }: { label?: string; rows?: number }) {
  return <div className="loading-table" role="status" aria-label={label} aria-busy="true"><span className="sr-only">{label}</span><Skeleton width={130} height={15} />{Array.from({ length: rows }, (_, index) => <div className="loading-table-row" key={index}><Skeleton width="80%" /><Skeleton /><Skeleton width="60%" /><Skeleton width="70%" /></div>)}</div>;
}

export function DashboardSkeleton({ stalled = false }: { stalled?: boolean }) {
  return <div className="dashboard-frame loading-dashboard mx-auto max-w-[1180px]" data-stalled={stalled}>
    <aside className="surface-sidebar loading-sidebar" aria-hidden="true"><Skeleton width={80} />{[0, 1, 2, 3].map(index => <Skeleton key={index} height={52} />)}<Skeleton width={80} />{[0, 1, 2].map(index => <Skeleton key={index} height={52} />)}</aside>
    <div className="dashboard-content"><ChartSkeleton label="Loading bot dashboard" /><div className="loading-controls" aria-hidden="true"><Skeleton width="38%" height={20} /><Skeleton width="65%" /><div className="loading-stat-row"><Skeleton height={45} /><Skeleton height={45} /><Skeleton height={45} /></div></div><TableSkeleton /></div>
  </div>;
}

function PlotSkeleton({ compact = false, room = false }: { compact?: boolean; room?: boolean }) {
  return <svg viewBox={`0 0 650 ${compact ? 110 : 270}`} className={room ? 'room-market-chart loading-market-plot' : compact ? 'replay-quote-chart' : 'replay-candle-chart'} aria-hidden="true">
    {[0, 1, 2, 3].map(index => {
      const y = 24 + index * (compact ? 20 : 65);
      return <g key={index}><rect x="8" y={y - 4} width="39" height="7" rx="2" className="loading-axis-placeholder"/><line x1="66" x2="636" y1={y} y2={y} className="replay-grid"/></g>;
    })}
    {[0, 1, 2, 3, 4].map(index => <rect key={index} x={65 + index * 132} y={compact ? 100 : 255} width="33" height="6" rx="2" className="loading-axis-placeholder"/>)}
  </svg>;
}

export function ReplaySkeleton({ label = 'Loading recorded observations…', showWindowControl = true }: { label?: string; showWindowControl?: boolean }) {
  return <div className="trade-replay replay-loading" role="status" aria-label={label} aria-busy="true">
    <span className="sr-only">{label}</span>
    {showWindowControl && <div className="replay-window-row" aria-hidden="true"><div className="loading-inline"><span>Window</span><Skeleton width={190} height={31}/></div><Skeleton width={105} height={29}/></div>}
    <div className="replay-summary" aria-hidden="true"><div><Skeleton width={200} height={18}/><Skeleton width="80%" height={11}/></div></div>
    <div className="replay-controls loading-replay-controls" aria-hidden="true"><Skeleton width={63} height={30}/><Skeleton width={83} height={30}/><div className="loading-inline"><span>Speed</span><Skeleton width={57} height={30}/></div><div className="loading-inline"><span>Candles</span><Skeleton width={57} height={30}/></div></div>
    <div className="replay-chart-title"><h4>BTC · sampled candles</h4><Skeleton width={130} height={9}/></div>
    <PlotSkeleton/>
    <div className="replay-chart-title replay-quote-heading"><h4>Contract bid / ask</h4><Skeleton width={130} height={9}/></div>
    <PlotSkeleton compact/>
    <div className="replay-timeline" aria-hidden="true"><Skeleton height={6}/><Skeleton width={48}/></div>
    <p className="replay-observed-at muted-text">{label}</p>
    <dl className="replay-facts">{['BTC', 'Target', 'BTC vs target', 'Countdown at sample', 'Bid / ask', 'Quoted spread'].map(name => <div key={name}><dt>{name}</dt><dd><Skeleton width="65%"/></dd></div>)}</dl>
    <div className="replay-decision" aria-hidden="true"><Skeleton width={125}/><Skeleton width="85%" height={10}/></div>
  </div>;
}

export function LiveRoomSkeleton({ error = '' }: { error?: string }) {
  return <div className="live-room loading-room" data-stalled={!!error} aria-busy={!error}>
    <header className="room-title-row"><div><Radio size={17}/><h1>Live trading room</h1><span className="room-feed-state" role="status">{error ? 'Market data delayed' : 'Connecting to market data…'}</span></div><Skeleton width={125}/></header>
    <section className="room-market-strip room-panel" aria-label="Loading current BTC market prices"><div className="room-instrument"><Bitcoin size={24}/><div><strong>Bitcoin <span>15m</span></strong><Skeleton width={145} height={9}/></div></div>{['BTC / USD', 'Target', 'BTC vs target', 'YES ask', 'NO ask', 'Closes in'].map((name, index) => <div className={`room-quote ${index === 3 || index === 4 ? 'room-contract-price' : ''} ${index === 5 ? 'room-countdown' : ''}`} key={name}><span>{name}</span><Skeleton width="80%" height={23}/><small><Skeleton width="60%" height={8}/></small></div>)}</section>
    {error && <div className="room-feed-errors" role="alert">{error}</div>}
    <div className="room-workspace-toolbar" aria-hidden="true"><Skeleton width={230}/><div className="loading-inline"><Skeleton width={58} height={32}/><Skeleton width={45} height={32}/><Skeleton width={36} height={32}/></div></div>
    <div className="room-workspace-grid">
      <div className="room-main-chart"><section className="room-chart room-panel" aria-label="Loading BTC chart"><header className="room-chart-toolbar"><Skeleton width={145} height={26}/><Skeleton width={90} height={19}/></header><div className="room-chart-caption"><Skeleton width={120}/><Skeleton width={175}/></div><PlotSkeleton room/><footer className="room-chart-footer"><Skeleton width={135} height={9}/><Skeleton width={100} height={9}/></footer></section></div>
      <section className="room-depth room-panel" aria-label="Loading order book"><header className="room-panel-heading"><h2>Order book</h2><Skeleton width={53} height={20}/></header><div className="room-depth-columns"><span>Price</span><span>Contracts</span><span>Total</span></div>{Array.from({ length: 13 }, (_, index) => index === 6 ? <div className="room-depth-mid" key={index}><Skeleton width={62} height={19}/><Skeleton width={55} height={9}/></div> : <div className="room-depth-row" key={index}>{[0, 1, 2].map(column => <Skeleton key={column} width="80%" height={10}/>)}</div>)}</section>
      <section className="room-bots room-panel" aria-label="Loading bot activity"><header className="room-panel-heading"><h2>Bot activity</h2></header>{[0, 1, 2].map(index => <div className="room-bot loading-room-bot" key={index}><Skeleton width="80%"/><Skeleton width="40%" height={9}/><Skeleton width="95%" height={10}/><Skeleton width="65%" height={10}/></div>)}</section>
      <section className="room-orders room-panel" aria-label="Loading current market trades"><header className="room-panel-heading"><h2>Orders & trades</h2><Skeleton width={120} height={10}/></header><div className="room-orders-scroll"><div className="loading-orders-head" aria-hidden="true">{['Time · NY', 'Bot', 'Side', 'Contracts', 'Entry', 'Status', 'P/L', 'Reason'].map(name => <span key={name}>{name}</span>)}</div>{[0, 1, 2].map(row => <div className="loading-order-row" key={row} aria-hidden="true">{Array.from({ length: 8 }, (_, column) => <Skeleton key={column} width="75%" height={10}/>)}</div>)}</div></section>
    </div>
    <div className="room-source-note" aria-hidden="true"><Skeleton width="70%" height={9}/></div>
  </div>;
}
