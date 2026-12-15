import React from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import type { DayTrades } from '../../types/performance';
import { fetchDayTrades } from '../../api/dashboard';
import { formatDay, formatProfit, shiftDay } from '../../lib/performance';
import { BOT_NAMES } from '../../content/bots';
import { TableSkeleton } from '../loading/Skeleton';
import { RecentTrades } from '../trades/RecentTrades';
import { ScalpTrades } from '../trades/ScalpTrades';
import { profitTone } from '../../utils/format';

export function DayTradesContent({ data }: { data: DayTrades }) {
  const summary = data.summary;
  return <>
    <dl className="day-trade-summary"><div><dt>{data.kind === 'scalp' ? 'Events recorded' : data.kind === 'live' ? 'Order attempts' : 'Trades made'}</dt><dd>{data.total}</dd></div><div><dt>Completed with verified P/L</dt><dd>{summary?.trades ?? 0}</dd></div><div><dt>{data.kind === 'live' ? 'Verified net P/L' : 'Realized paper P/L'}</dt><dd className={profitTone(Number(summary?.profitLoss ?? 0))}>{formatProfit(Number(summary?.profitLoss ?? 0))}</dd></div></dl>
    <p className="day-trades-note">{data.kind === 'scalp' ? 'OPEN and CLOSE events are shown on the New York date when each happened. Realized P/L includes closes only.' : 'All entries and order attempts from this New York date, including pending results and unfilled or rejected orders. P/L includes completed results only.'}</p>
    {data.rows.length ? data.kind === 'scalp' ? <ScalpTrades rows={data.rows} title="Scalp events for this day" /> : <RecentTrades title={data.kind === 'live' ? 'All orders for this day' : 'All trades for this day'} rows={data.rows} live={data.kind === 'live'} botId={data.botId} /> : <div className="day-trades-empty"><h3>No {data.kind === 'live' ? 'orders' : 'trades'} recorded on this date</h3><p>Choose another day using the arrows or calendar.</p></div>}
    {Object.values(data.excluded).some(value => value > 0) && <p className="day-trades-note">Some records were excluded from the P/L summary because their dates or results were invalid, or they were duplicates. The ledger rows remain visible above.</p>}
  </>;
}

export function DayTradesPanel({ botId, date, today, onDateChange }: { botId: string; date: string; today: string; onDateChange: (date: string) => void }) {
  const [state, setState] = React.useState<{ key: string; data?: DayTrades; error?: string }>({ key: '' });
  const [revision, refresh] = React.useState(0);
  const requestKey = `${botId}:${date}:${revision}`;
  React.useEffect(() => {
    const controller = new AbortController();
    void fetchDayTrades(botId, date, controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ key: requestKey, data });
    }).catch(error => { if (!controller.signal.aborted) setState({ key: requestKey, error: error instanceof Error ? error.message : 'Could not load daily trades' }); });
    return () => controller.abort();
  }, [botId, date, requestKey]);
  const current = state.key === requestKey ? state : null;
  return <div className="day-trades-panel" role="tabpanel" id="performance-day-panel" aria-labelledby="performance-day-tab">
    <header className="day-trades-heading"><div><span className="day-trades-bot">{BOT_NAMES[botId as keyof typeof BOT_NAMES] ?? botId}</span><h3>{formatDay(date, true)}</h3><p>New York · complete ledger history</p></div><div className="day-trades-controls"><button type="button" className="surface-button" aria-label="Previous day" onClick={() => onDateChange(shiftDay(date, -1))}><ChevronLeft size={17} /></button><button type="button" className="surface-button" aria-label="Next day" disabled={date >= today} onClick={() => onDateChange(shiftDay(date, 1))}><ChevronRight size={17} /></button><button type="button" className="surface-button" onClick={() => refresh(value => value + 1)}><RefreshCw size={14} /> Refresh</button></div></header>
    {!current && <TableSkeleton label={`Loading all trades for ${formatDay(date)}`} />}
    {current?.error && <div className="day-trades-error" role="alert"><p>{current.error}</p><button type="button" className="surface-button" onClick={() => refresh(value => value + 1)}>Try again</button></div>}
    {current?.data && <DayTradesContent data={current.data} />}
  </div>;
}
