import type { TradeRow } from '../types/trades';

function object(value: string | undefined): Record<string, unknown> {
  try { const parsed = JSON.parse(value || ''); return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}; }
  catch { return {}; }
}
function numeric(value: unknown): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') return null;
  const result = Number(value);
  return Number.isFinite(result) && result >= 0 ? result : null;
}
function text(value: unknown): string { return typeof value === 'string' ? value.slice(0, 1200) : ''; }

export function executionEvidence(row: TradeRow) {
  const saved = object(row.entry_order_context), response = object(row.response);
  const order = response.order && typeof response.order === 'object' && !Array.isArray(response.order) ? response.order as Record<string, unknown> : response;
  const tif = text(saved.timeInForce) || text(order.time_in_force);
  const rawStatus = (row.fill_status || '').toUpperCase();
  const status = ['FILLED', 'PARTIAL', 'UNFILLED', 'REJECTED', 'UNKNOWN'].includes(rawStatus) ? rawStatus
    : row.status === 'SUBMISSION_UNKNOWN' ? 'UNKNOWN' : row.error ? 'REJECTED' : 'UNKNOWN';
  const filled = status === 'UNKNOWN' ? null : numeric(row.filled_count), requested = numeric(row.submitted_count || row.contracts);
  const limit = numeric(row.entry_price) ?? numeric(saved.limitPrice);
  const responseReason = text(order.cancel_reason) || text(order.cancellation_reason) || text(order.reject_reason) || text(order.rejection_reason);
  const exchangeFacts = Object.fromEntries(['status', 'fill_count', 'fill_count_fp', 'remaining_count', 'remaining_count_fp'].filter(key => typeof order[key] === 'string' || typeof order[key] === 'number').map(key => [key, String(order[key])]));
  return { status, filled, requested, limit, tif, tifLabel: tif === 'immediate_or_cancel' ? 'Immediate or cancel (IOC)' : tif === 'fill_or_kill' ? 'Fill or kill (FOK)' : tif || 'Not recorded', exchangeFacts,
    bestAsk: numeric(saved.bestAsk), visibleAtLimit: numeric(saved.visibleContractsAtLimit), bookAt: text(saved.bookAt),
    responseReason, exchangeStatus: row.status || text(order.status), rawError: row.error || row.sync_error || '',
    progress: filled !== null && requested !== null && requested > 0 ? Math.max(0, Math.min(1, filled / requested)) : null };
}
