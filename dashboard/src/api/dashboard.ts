import type { BotCommand, EntryPriceRange, BotPreferences } from '../types/bots';
import type { DashboardStats, ResultSync } from '../types/dashboard';
import type { ReplayResponse, ReplayWindow } from '../types/replay';
import type { DecisionResponse, DecisionDetail } from '../types/decisions';
import type { LiveRoomData } from '../types/liveRoom';
import type { DayTrades } from '../types/performance';

type SyncResponse = { resultSync?: ResultSync; error?: string };

async function requestJson<T>(path: string, fallbackError: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, options);
  const body = await response.text();
  if (response.headers.get('Content-Type')?.includes('text/html') || /^\s*<(?:!doctype|html)/i.test(body)) {
    throw new Error('The dashboard server is running an older version. Restart the dashboard server from this project, refresh the page, then try again.');
  }
  let result: T & { message?: string; error?: string };
  try { result = JSON.parse(body); }
  catch { throw new Error(`${fallbackError}. The server returned an invalid response. Check that the Python dashboard server is running.`); }
  if (!response.ok) throw new Error(result?.message || result?.error || fallbackError);
  if (!result || typeof result !== 'object') throw new Error(`${fallbackError}. The server returned an invalid response.`);
  return result;
}

function postJson<T>(path: string, body: object, fallbackError: string): Promise<T> {
  return requestJson<T>(path, fallbackError, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function fetchDashboardStats() {
  return requestJson<DashboardStats>('/api/stats', 'Could not load dashboard');
}

export function fetchDayTrades(botId: string, date: string, signal?: AbortSignal) {
  return requestJson<DayTrades>(`/api/trades/day?${new URLSearchParams({ botId, date })}`, 'Could not load trades for this date', { signal });
}

export function fetchLiveRoom(signal?: AbortSignal) {
  return requestJson<LiveRoomData>('/api/live-room', 'Could not load the live market room', { signal });
}

export function fetchDecisions(query: URLSearchParams, signal?: AbortSignal) {
  return requestJson<DecisionResponse>(`/api/decisions?${query}`, 'Could not load decision history', { signal });
}

export function fetchDecisionDetail(botId: string, ticker: string, signal?: AbortSignal) {
  return requestJson<DecisionDetail>(`/api/decisions?${new URLSearchParams({ botId, ticker })}`, 'Could not load market decisions', { signal });
}

export function checkDecisionSettlement(botId: string, ticker: string) {
  return postJson<{ running: boolean; result?: string | null; error?: string | null }>('/api/decisions/settlement', { botId, ticker }, 'Could not check market settlement');
}

export function fetchTradeReplay(botId: string, tradeId: string, refresh = false, signal?: AbortSignal, window: ReplayWindow = 'entry') {
  const query = new URLSearchParams({ botId, tradeId, ...(refresh ? { refresh: '1' } : {}), window });
  return requestJson<ReplayResponse>(`/api/trades/replay?${query}`, 'Could not load trade replay', { signal });
}

export function fetchResultSync() {
  return requestJson<ResultSync>('/api/results/status', 'Could not check results update');
}

export function startResultSync() {
  return postJson<SyncResponse>('/api/results/refresh', {}, 'Could not update results');
}

export function cancelResultSync() {
  return postJson<SyncResponse>('/api/results/cancel', {}, 'Could not stop results refresh');
}

export function saveBotSettings(botId: string, settings: BotPreferences) {
  return postJson<{ ok: boolean; settings: BotPreferences }>('/api/bots/settings', { botId, settings }, 'Could not save bot settings');
}

export function sendBotAction(botId: string, action: BotCommand, tradeBudget?: string, dailyLiveOrderLimit?: string, entryPriceRange?: EntryPriceRange | null, expectedSettingsFingerprint?: string) {
  return postJson<{ message?: string; error?: string }>('/api/bots/' + action, {
    botId,
    ...(action === 'start' && tradeBudget !== undefined ? { tradeBudget } : {}),
    ...(action === 'start' && dailyLiveOrderLimit !== undefined ? { dailyLiveOrderLimit } : {}),
    ...(action === 'start' && entryPriceRange !== undefined ? { entryPriceRange } : {}),
    ...(action === 'start' && expectedSettingsFingerprint !== undefined ? { expectedSettingsFingerprint } : {}),
  }, 'Bot action failed');
}
