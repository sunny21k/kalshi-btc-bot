import React from 'react';
import { Radio, WifiOff } from 'lucide-react';
import type { LiveRoomData, RoomTrade } from '../../types/liveRoom';
import { BOT_NAMES } from '../../content/bots';
import { useLiveRoom } from '../../hooks/useLiveRoom';
import { roomCents, roomClock, roomCountdown, roomMoney } from '../../lib/liveRoom';
import { MarketChart } from './MarketChart';
import { MarketDepth } from './MarketDepth';
import { RoomBotActivity } from './RoomBotActivity';
import { RoomTrades } from './RoomTrades';
import { TradeDetails } from '../trades/TradeDetails';
import { LiveRoomSkeleton } from '../loading/Skeleton';
import { SubjectImage } from '../ui/SubjectImage';

export function LiveRoom() {
  const state = useLiveRoom();
  return <LiveRoomView {...state} />;
}

export function LiveRoomView({ data, now, error = '' }: { data: LiveRoomData | null; now: number; error?: string }) {
  const [mode, setMode] = React.useState('');
  const [selected, setSelected] = React.useState<RoomTrade | null>(null);
  const market = data?.market;
  const closed = !!market && market.closeAt <= now;
  const state = error || data && now - data.generatedAt > 15000 || closed ? 'stale' : data?.state ?? 'connecting';
  const labels = { live: 'Live market data', connecting: 'Connecting to market data', waiting: 'Waiting for the next market', degraded: 'Feed needs attention', stale: closed ? 'Waiting for the next market' : 'Market data delayed' };
  const difference = data?.btc && market?.targetPrice !== null && market?.targetPrice !== undefined ? data.btc.price - market.targetPrice : null;
  const bookFresh = !!data?.book && now - data.book.at <= 15000 && !closed;
  const btcFresh = !!data?.btc && now - data.btc.at <= 15000;
  const trades = (data?.trades ?? []).filter(item => !mode || item.mode === mode);
  const current = selected ? (data?.trades ?? []).find(item => item.botId === selected.botId && item.row.trade_id === selected.row.trade_id && item.row.event === selected.row.event) ?? selected : null;
  if (!data) return <LiveRoomSkeleton error={error} />;
  return <div className="live-room">
    <header className="room-title-row"><div><Radio size={17} /><h1>Live trading room</h1><span className={`room-feed-state room-state-${state}`} role="status"><i />{labels[state]}</span></div><div className="room-clock">{roomClock(now)} <span>New York</span></div></header>
    <section className="room-market-strip room-panel" aria-label="Current BTC market prices"><div className="room-instrument"><SubjectImage subject="bitcoin" size={25}/><div><strong>Bitcoin <span>15m</span></strong><small title={market?.ticker}>{market?.ticker || 'Finding an open market…'}</small></div></div>
      <div className={`room-quote ${!btcFresh ? 'room-data-stale' : ''}`}><span>BTC / USD</span><strong>{roomMoney(data?.btc?.price)}</strong><small>Coinbase{data?.btc && !btcFresh ? ' · delayed' : ''}</small></div>
      <div className="room-quote"><span>Target</span><strong>{roomMoney(market?.targetPrice)}</strong><small>Market strike</small></div>
      <div className={`room-quote ${!btcFresh ? 'room-data-stale' : ''}`}><span>BTC vs target</span><strong className={difference === null ? '' : difference >= 0 ? 'room-yes-text' : 'room-no-text'}>{roomMoney(difference, true)}</strong><small>{difference === null ? 'Awaiting target' : difference >= 0 ? 'Above target' : 'Below target'}</small></div>
      <div className={`room-quote room-contract-price ${!bookFresh ? 'room-data-stale' : ''}`}><span>YES ask</span><strong className="room-yes-text">{roomCents(data?.book?.yesAsk)}</strong><small>Bid {roomCents(data?.book?.yesBid)}</small></div>
      <div className={`room-quote room-contract-price ${!bookFresh ? 'room-data-stale' : ''}`}><span>NO ask</span><strong className="room-no-text">{roomCents(data?.book?.noAsk)}</strong><small>Bid {roomCents(data?.book?.noBid)}</small></div>
      <div className="room-quote room-countdown"><span>Closes in</span><strong>{roomCountdown(market?.closeAt, now)}</strong><small>{market ? `${roomClock(market.closeAt).slice(0, 5)} NY` : '15-minute market'}</small></div>
    </section>
    {(error || Object.keys(data?.errors ?? {}).length > 0) && <div className="room-feed-errors" role="alert"><WifiOff size={15} /><div>{error && <p>{error}</p>}{Object.entries(data?.errors ?? {}).map(([source, message]) => <p key={source}>{source === 'btc' ? 'BTC feed' : source === 'market' ? 'Kalshi feed' : 'Monitor'}: {message}</p>)}</div></div>}
    <div className="room-workspace-toolbar"><span>{market?.title || 'BTC 15-minute market'}</span><div className="room-tabs" aria-label="Bot mode filter">{[['', 'All bots'], ['paper', 'Paper'], ['live', 'Live']].map(([value, label]) => <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>{label}</button>)}</div></div>
    <div className="room-workspace-grid"><div className="room-main-chart"><MarketChart data={data} now={now} trades={trades} onTrade={setSelected} /></div><MarketDepth data={data} now={now} /><RoomBotActivity data={data} mode={mode} /><RoomTrades data={data} now={now} trades={trades} onTrade={setSelected} /></div>
    <footer className="room-source-note"><span>Market data refreshes about every {data?.pollSeconds || 2}s plus feed latency. Candles are built from sampled BTC prices{data?.seedSource ? `; earlier samples: ${BOT_NAMES[data.seedSource as keyof typeof BOT_NAMES] || data.seedSource} (${data.seedSource.includes('live') ? 'live' : 'paper'})` : '; history begins when observations become available'}.</span><span>Live trade markers use order-attempt times. Positions reflect bot ledgers.</span></footer>
    {current && <TradeDetails row={current.row} live={current.mode === 'live'} botId={current.botId} onClose={() => setSelected(null)} />}
  </div>;
}
