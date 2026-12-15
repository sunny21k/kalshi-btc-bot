import type { DepthLevel, LivePoint, LiveRoomData, RoomTrade } from '../types/liveRoom';
import { sampledCandles } from './tradeReplay';

export const roomMoney = (value: number | null | undefined, signed = false) => value === null || value === undefined || !Number.isFinite(value) ? '--' : value.toLocaleString('en-US', { style: 'currency', currency: 'USD', signDisplay: signed ? 'exceptZero' : 'auto' });
export const roomCents = (value: number | null | undefined) => value === null || value === undefined || !Number.isFinite(value) ? '--' : `${(value * 100).toFixed(1)}¢`;
export const roomNumber = (value: unknown): number | null => value === '' || value === null || value === undefined || !Number.isFinite(Number(value)) ? null : Number(value);
export const roomClock = (value: number) => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(value);
export function roomCountdown(closeAt: number | undefined, now: number) {
  if (closeAt === undefined) return '--:--';
  const seconds = Math.max(0, Math.ceil((closeAt - now) / 1000));
  return `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
}

export function roomCandles(points: LivePoint[], interval: number, start: number, end: number, now: number) {
  const valid = points.filter(point => point.btcPrice !== null && Number.isFinite(point.btcPrice) && point.btcPrice > 0);
  return sampledCandles(valid.map(point => ({ ...point, btcPrice: point.btcPrice!, timestamp: '', secondsRemaining: null, targetPrice: null,
    priceDifference: null, decision: '', reason: '', strategy: '', runId: '' })), interval, start, end, now);
}

export function roomQuotePath(points: LivePoint[], field: 'yesBid' | 'yesAsk' | 'noBid' | 'noAsk', now: number,
  x: (time: number) => number, y: (value: number) => number) {
  let result = '', previous: number | null = null;
  for (const point of [...points].sort((a, b) => (a.quoteAt ?? a.time) - (b.quoteAt ?? b.time))) {
    const at = point.quoteAt ?? point.time;
    if (at > now) continue;
    const value = point[field];
    if (value === null || !Number.isFinite(value) || value < 0 || value > 1) { previous = null; continue; }
    result += `${previous === null || at - previous > 20000 ? 'M' : 'L'}${x(at).toFixed(2)},${y(value).toFixed(2)} `;
    previous = at;
  }
  return result.trim();
}

export function cumulativeDepth(levels: DepthLevel[]) {
  let total = 0;
  return levels.map(level => ({ ...level, total: total += level.quantity }));
}

export function roomOpenPositions(trades: RoomTrade[]): RoomTrade[] {
  const closed = new Set(trades.filter(item => item.row.event === 'CLOSE').map(item => `${item.botId}:${item.row.trade_id}`));
  return trades.filter(item => {
    const row = item.row;
    return !row.actual_result && row.status !== 'CLOSED' && row.event !== 'CLOSE' && !closed.has(`${item.botId}:${row.trade_id}`)
      && (item.mode === 'paper' || ['FILLED', 'PARTIAL'].includes(row.fill_status) && (roomNumber(row.filled_count) ?? 0) > 0);
  });
}

export function roomTradeMarkers(trades: RoomTrade[]) {
  return trades.flatMap(item => {
    const row = item.row;
    const marker = (at: string, exit: boolean) => ({ item, time: Date.parse(at), exit,
      btcPrice: exit ? null : roomNumber(row.entry_btc_price),
      contractPrice: roomNumber(exit ? row.exit_price : row.entry_price),
      filled: item.mode === 'paper' || ['FILLED', 'PARTIAL'].includes(row.fill_status) });
    if (row.event === 'CLOSE') return [marker(row.closed_at || row.timestamp, true)];
    const entries = [marker(row.opened_at || row.timestamp, false)];
    if (row.status === 'CLOSED' && row.closed_at) entries.push(marker(row.closed_at, true));
    return entries;
  }).filter(marker => Number.isFinite(marker.time));
}

export function quotedPositionProfit(item: RoomTrade, data: LiveRoomData, now: number): number | null {
  const row = item.row;
  if (!data.book || now - data.book.at > 15000 || !data.market || data.market.closeAt <= now) return null;
  const bid = row.side === 'YES' ? data.book.yesBid : row.side === 'NO' ? data.book.noBid : null;
  const count = roomNumber(item.mode === 'live' ? row.filled_count : row.contracts);
  const cost = roomNumber(item.mode === 'live' ? row.fill_cost : row.cost);
  const fees = item.mode === 'live' ? roomNumber(row.fees_paid) : 0;
  return bid === null || count === null || count <= 0 || cost === null || fees === null ? null : bid * count - cost - fees;
}
