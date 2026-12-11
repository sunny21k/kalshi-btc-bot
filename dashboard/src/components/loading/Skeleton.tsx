import type { CSSProperties } from 'react';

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

export function LiveRoomSkeleton({ error = '' }: { error?: string }) {
  return <div className="loading-room" data-stalled={!!error}><header><h1>Live trading room</h1><p className="muted-text" role="status">{error ? 'Market data delayed' : 'Connecting to market data…'}</p>{error && <p className="money-negative" role="alert">{error}</p>}</header><div className="loading-stat-row" aria-hidden="true">{[0, 1, 2, 3, 4].map(index => <div key={index}><Skeleton width="60%" /><Skeleton height={24} /></div>)}</div><ChartSkeleton label="Loading market chart" /><TableSkeleton label="Loading market activity" /></div>;
}
