import React from 'react';
import type { LiveRoomData } from '../../types/liveRoom';
import { cumulativeDepth, roomCents } from '../../lib/liveRoom';

export function MarketDepth({ data, now }: { data: LiveRoomData | null; now: number }) {
  const [side, setSide] = React.useState<'YES' | 'NO'>('YES');
  const book = data?.book;
  const stale = !book || now - book.at > 15000 || !data?.market || data.market.closeAt <= now;
  const bids = cumulativeDepth((side === 'YES' ? book?.yesBids : book?.noBids)?.slice(0, 6) ?? []);
  const asks = cumulativeDepth((side === 'YES' ? book?.yesAsks : book?.noAsks)?.slice(0, 6) ?? []);
  const maximum = Math.max(1, ...bids.map(row => row.total), ...asks.map(row => row.total));
  const mid = bids.length && asks.length ? (bids[0].price + asks[0].price) / 2 : null;
  const quantity = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const rows = (levels: typeof bids, kind: string) => levels.map(level => <div className={`room-depth-row room-depth-${kind}`} key={level.price}><i style={{ width: `${level.total / maximum * 100}%` }} /><span>{roomCents(level.price)}</span><span>{quantity(level.quantity)}</span><span>{quantity(level.total)}</span></div>);
  return <section className="room-depth room-panel" aria-label="Current market order book">
    <header className="room-panel-heading"><h2>Order book</h2><div className="room-tabs">{(['YES', 'NO'] as const).map(value => <button key={value} type="button" aria-pressed={side === value} onClick={() => setSide(value)}>{value}</button>)}</div></header>
    <div className="room-depth-columns"><span>Price</span><span>Contracts</span><span>Total</span></div>
    <div className={`room-depth-levels ${stale ? 'room-data-stale' : ''}`}>{rows([...asks].reverse(), 'ask')}</div>
    <div className="room-depth-mid"><strong>{roomCents(mid)}</strong><span>{stale ? 'Quotes stale / unavailable' : `Spread ${roomCents(book?.spread)}`}</span></div>
    <div className={`room-depth-levels ${stale ? 'room-data-stale' : ''}`}>{rows(bids, 'bid')}</div>
    {!bids.length && !asks.length && <p className="room-empty">No order-book depth available.</p>}
    <p className="room-depth-note">{side} asks are derived from opposing bids. Quantities are a snapshot, not guaranteed fills.</p>
  </section>;
}
