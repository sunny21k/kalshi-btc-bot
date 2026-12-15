import type { BotRuntime } from './bots';
import type { TradeRow } from './trades';

export type DepthLevel = { price: number; quantity: number };
export type LivePoint = { time: number; quoteAt?: number | null; btcPrice: number | null; yesBid: number | null; yesAsk: number | null; noBid: number | null; noAsk: number | null; source: string; ticker: string };
export type RoomTrade = { botId: string; mode: 'paper' | 'live'; row: TradeRow };
export type LiveRoomData = {
  generatedAt: number; state: 'connecting' | 'waiting' | 'live' | 'degraded' | 'stale'; pollSeconds: number;
  market: { ticker: string; title: string; openAt: number; closeAt: number; targetPrice: number | null } | null;
  btc: { price: number; at: number; ageSeconds: number } | null;
  book: { at: number; ageSeconds: number; yesBids: DepthLevel[]; yesAsks: DepthLevel[]; noBids: DepthLevel[]; noAsks: DepthLevel[];
    yesBid: number | null; yesAsk: number | null; noBid: number | null; noAsk: number | null; spread: number | null; crossed: boolean } | null;
  points: LivePoint[]; seedSource: string | null; errors: Record<string, string>;
  bots: Array<{ id: string; mode: string; runtime: BotRuntime }>; trades: RoomTrade[];
};
