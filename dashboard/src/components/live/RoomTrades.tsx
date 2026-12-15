import React from 'react';
import type { LiveRoomData, RoomTrade } from '../../types/liveRoom';
import { BOT_NAMES } from '../../content/bots';
import { orderExplanation, tradeEntryExplanation } from '../../lib/decisionReasons';
import { quotedPositionProfit, roomClock, roomMoney, roomNumber, roomOpenPositions } from '../../lib/liveRoom';

export function RoomTrades({ data, now, trades, onTrade }: { data: LiveRoomData | null; now: number; trades: RoomTrade[]; onTrade: (trade: RoomTrade) => void }) {
  const [tab, setTab] = React.useState<'orders' | 'positions'>('orders');
  const positions = roomOpenPositions(trades);
  const rows = tab === 'positions' ? positions : trades;
  return <section className="room-orders room-panel"><header className="room-panel-heading"><div className="room-tabs" aria-label="Trading activity views"><button type="button" aria-pressed={tab === 'orders'} onClick={() => setTab('orders')}>Orders & trades <span>{trades.length}</span></button><button type="button" aria-pressed={tab === 'positions'} onClick={() => setTab('positions')}>Open positions <span>{positions.length}</span></button></div><span className="room-orders-scope">Current market · bot ledgers</span></header>
    <div className="room-orders-scroll" role="region" aria-label="Current market bot orders and positions" tabIndex={0}><table className="trade-table room-orders-table"><caption className="sr-only">{tab === 'orders' ? 'Current market bot orders and trades' : 'Open positions recorded by bots'}</caption><thead><tr><th>Time · NY</th><th>Bot</th><th>Side</th><th>Contracts</th><th>Entry</th><th>Status</th><th>P/L</th><th>Reason</th></tr></thead><tbody>{rows.map(item => {
      const row = item.row, explanation = item.mode === 'live' ? orderExplanation(row) : tradeEntryExplanation(row);
      const realized = roomNumber(row.profit_loss);
      const open = positions.some(position => position.botId === item.botId && position.row.trade_id === row.trade_id);
      const quoted = realized === null && open && data ? quotedPositionProfit(item, data, now) : null;
      const profit = realized ?? quoted;
      const status = item.mode === 'live' ? row.fill_status || 'UNKNOWN' : row.event || (row.status === 'CLOSED' ? 'Sold' : row.actual_result ? 'Settled' : 'Open');
      return <tr key={`${item.botId}-${row.trade_id}-${row.event || ''}`} onClick={() => onTrade(item)} className="trade-row-clickable"><td><button type="button" className="trade-detail-trigger" aria-label={`Open ${row.trade_id} details`} onClick={() => onTrade(item)}>{roomClock(Date.parse(row.timestamp))}</button></td><td>{BOT_NAMES[item.botId as keyof typeof BOT_NAMES] || item.botId}<small className="room-table-note">{item.mode === 'live' ? 'Live' : 'Paper'}</small></td><td className={row.side === 'YES' ? 'room-yes-text' : 'room-no-text'}>{row.side}</td><td>{item.mode === 'live' ? `${row.filled_count || '?'} / ${row.submitted_count || row.contracts || '?'}` : row.contracts || '--'}</td><td>{roomMoney(roomNumber(row.entry_price))}</td><td>{status === 'UNKNOWN' ? 'Unverified' : status}</td><td className={profit === null ? 'muted-text' : profit >= 0 ? 'money-positive' : 'money-negative'} title={realized !== null ? 'Recorded realized P/L' : 'Quoted at the current sell bid with recorded entry fees. Exit fees and fill availability are not modeled.'}>{roomMoney(profit, true)}{quoted !== null && <small className="room-table-note">Quoted</small>}</td><td className="room-table-reason" title={explanation.summary}>{explanation.title}</td></tr>;
    })}{!rows.length && <tr><td colSpan={8} className="table-empty muted-text">{tab === 'positions' ? 'No open bot positions recorded in this market.' : 'No bot orders or trades recorded in this market yet.'}</td></tr>}</tbody></table></div>
  </section>;
}
