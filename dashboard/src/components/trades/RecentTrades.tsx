import React from 'react';
import type { TradeRow } from '../../types/trades';
import { fmtDateTime, moneyClass, shortId, tableMoney } from '../../utils/format';
import { TradeTable } from './TradeTable';
import { TickerLabel } from './TickerLabel';
import { EntryDirection } from './EntryDirection';
import { TradeDetails } from './TradeDetails';
import { tradeEntryExplanation, orderExplanation } from '../../lib/decisionReasons';

export function RecentTrades({ title, rows, live, botId }: { title: string; rows: TradeRow[]; live?: boolean; botId?: string }) {
  const items = rows ?? [];
  const paperStops = !live && botId === 'btc15_dual_paper';
  const [selected, setSelected] = React.useState<TradeRow | null>(null);
  const current = selected ? items.find(row => row.trade_id && row.trade_id === selected.trade_id) ?? selected : null;

  return (
    <><TradeTable title={title} count={items.length} variant={live ? 'live' : undefined}>
      <thead>
        <tr>
          <th scope="col">ID</th><th scope="col">Made</th><th scope="col">Ticker</th><th scope="col">Side</th><th scope="col" className="table-number">Entry</th>
          {live && <><th scope="col" className="table-number">Filled</th><th scope="col">Status</th><th scope="col" className="table-number">Fees</th></>}
          {paperStops && <><th scope="col">Status</th><th scope="col" className="table-number">Exit</th></>}
          <th scope="col" title="BTC price movement; click a trade for its source and observations">BTC at entry</th>
          <th scope="col">Result</th><th scope="col" className="table-number">{live ? 'Net P/L' : 'P/L'}</th><th scope="col">Reason</th><th scope="col">Strategy</th>
        </tr>
      </thead>
      <tbody>
        {items.map((row, index) => {
          const reason = live && !['FILLED', 'PARTIAL'].includes(row.fill_status) ? orderExplanation(row) : tradeEntryExplanation(row);
          return (
          <tr className="trade-row-clickable" onClick={() => setSelected(row)} key={`${row.trade_id || row.ticker}-${index}`}>
            <td className="table-id muted-text" title={row.trade_id}><button type="button" className="trade-detail-trigger" onClick={() => setSelected(row)} aria-label={`View trade ${shortId(row.trade_id) || row.ticker} details`}>{shortId(row.trade_id) || 'View'}</button></td>
            <td className="table-time" title={row.timestamp}><time dateTime={row.timestamp}>{fmtDateTime(row.timestamp) || '--'}</time></td>
            <td><TickerLabel value={row.ticker} /></td>
            <td className="table-side">{row.side || '--'}</td>
            <td className="table-number" title={row.entry_price}>{tableMoney(row.entry_price)}</td>
            {live && <>
              <td className="table-number">{row.filled_count || '?'} / {row.submitted_count || row.contracts || '?'}</td>
              <td className={`table-status ${row.fill_status === 'REJECTED' ? 'money-negative' : row.fill_status === 'FILLED' ? 'money-positive' : 'muted-heading'}`} title={row.sync_error || row.error}>
                {row.fill_status === 'UNKNOWN' ? 'Unverified' : row.fill_status || '--'}
              </td>
              <td className="table-number" title={row.fees_paid}>{tableMoney(row.fees_paid)}</td>
            </>}
            {paperStops && <><td title={row.exit_reason}>{row.status === 'CLOSED' ? 'Stopped out' : row.actual_result ? 'Settled' : 'Open'}</td><td className="table-number">{tableMoney(row.exit_price)}</td></>}
            <td><EntryDirection row={row} /></td>
            <td className={row.actual_result ? 'table-side' : 'muted-text'}>{row.actual_result || '--'}</td>
            <td className={`table-number table-profit ${row.profit_loss ? moneyClass(row.profit_loss) : 'muted-text'}`} title={row.profit_loss}>
              {row.profit_loss ? tableMoney(row.profit_loss, true) : live ? row.fill_status === 'UNFILLED' ? 'No fill' : row.fill_status === 'REJECTED' ? '--' : 'Pending' : '--'}
            </td>
            <td><span className="table-reason" title={reason.summary}>{reason.title}</span></td>
            <td><span className="table-strategy muted-heading" title={row.strategy_name}>{row.strategy_name || '--'}</span></td>
          </tr>
        ); })}
        {!items.length && (
          <tr>
            <td className="table-empty muted-text" colSpan={live ? 13 : paperStops ? 12 : 10}>No trades yet</td>
          </tr>
        )}
      </tbody>
    </TradeTable>{current && <TradeDetails row={current} live={live} botId={botId} onClose={() => setSelected(null)} />}</>
  );
}
