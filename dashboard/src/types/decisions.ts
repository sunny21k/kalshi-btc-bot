import type { DecisionSample } from '../lib/decisionReasons';
import type { TradeRow } from './trades';

export type DecisionState = 'skipped' | 'signal' | 'traded' | 'unfilled' | 'rejected' | 'unknown';
export type DecisionMarket = {
  botId: string; ticker: string; firstAt: number; lastAt: number; observationCount: number;
  state: DecisionState; result: string; sample: DecisionSample; tradeCount: number; source: 'legacy' | 'recorded';
  order?: TradeRow;
};
export type DecisionResponse = {
  rows: DecisionMarket[]; total: number; counts: Partial<Record<DecisionState, number>>; offset: number; limit: number;
  loading: boolean; ready: boolean; error?: string | null; updatedAt?: number | null;
  progress?: { observations?: number; files?: number; totalFiles?: number };
};
export type DecisionDetail = Pick<DecisionResponse, 'loading' | 'ready' | 'error'> & {
  groups?: Array<{ firstAt: number; lastAt: number; count: number; sample: DecisionSample }>;
  trades?: TradeRow[];
  result?: string;
  settlementCheck?: { running?: boolean; result?: string | null; error?: string | null };
};
