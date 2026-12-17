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
function time(value: unknown): number | null {
  const result = typeof value === 'string' && value ? Date.parse(value) : NaN;
  return Number.isFinite(result) ? result : null;
}
function elapsed(start: number | null, end: number | null): number | null {
  return start !== null && end !== null && end >= start ? Math.round(end - start) : null;
}
const quantity = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });
const cents = (value: number) => `${(value * 100).toFixed(2)}¢`;

export function executionEvidence(row: TradeRow) {
  const saved = object(row.entry_order_context), response = object(row.response);
  const order = response.order && typeof response.order === 'object' && !Array.isArray(response.order) ? response.order as Record<string, unknown> : response;
  const tif = text(saved.timeInForce) || text(order.time_in_force);
  const rawStatus = (row.fill_status || '').toUpperCase();
  const status = ['FILLED', 'PARTIAL', 'UNFILLED', 'REJECTED', 'UNKNOWN'].includes(rawStatus) ? rawStatus
    : row.status === 'SUBMISSION_UNKNOWN' ? 'UNKNOWN' : row.error ? 'REJECTED' : 'UNKNOWN';
  const filled = status === 'UNKNOWN' ? null : numeric(row.filled_count), requested = numeric(row.submitted_count || row.contracts) ?? numeric(saved.requestedContracts);
  const limit = numeric(row.entry_price) ?? numeric(saved.limitPrice);
  const responseReason = text(order.cancel_reason) || text(order.cancellation_reason) || text(order.reject_reason) || text(order.rejection_reason);
  const exchangeFacts = Object.fromEntries(['status', 'fill_count', 'fill_count_fp', 'remaining_count', 'remaining_count_fp', 'ts_ms'].filter(key => typeof order[key] === 'string' || typeof order[key] === 'number').map(key => [key, String(order[key])]));
  const bookAt = text(saved.bookAt), bookMs = time(bookAt), orderMs = time(row.timestamp);
  const stamp = numeric(order.ts_ms);
  const exchangeMs = stamp !== null && Number.isFinite(new Date(stamp).getTime()) ? stamp : null;
  const bestAsk = numeric(saved.bestAsk), visibleAtLimit = numeric(saved.visibleContractsAtLimit);
  return { status, filled, requested, limit, tif, tifLabel: tif === 'immediate_or_cancel' ? 'Immediate or cancel (IOC)' : tif === 'fill_or_kill' ? 'Fill or kill (FOK)' : tif || 'Not recorded', exchangeFacts,
    bestAsk, visibleAtLimit, bookAt, orderAt: row.timestamp || '', exchangeAt: exchangeMs === null ? '' : new Date(exchangeMs).toISOString(),
    bookToOrderMs: elapsed(bookMs, orderMs), bookToExchangeMs: elapsed(bookMs, exchangeMs),
    priceHeadroom: limit !== null && bestAsk !== null ? limit - bestAsk : null,
    sizeShortfall: requested !== null && visibleAtLimit !== null ? Math.max(0, requested - visibleAtLimit) : null,
    coverage: requested !== null && requested > 0 && visibleAtLimit !== null ? visibleAtLimit / requested : null,
    responseReason, exchangeStatus: row.status || text(order.status), rawError: row.error || row.sync_error || '',
    progress: filled !== null && requested !== null && requested > 0 ? Math.max(0, Math.min(1, filled / requested)) : null };
}

export function unfilledExplanation(evidence: ReturnType<typeof executionEvidence>) {
  const { requested, limit, bestAsk, visibleAtLimit, responseReason, tif } = evidence;
  const request = `${requested === null ? 'The requested' : quantity(requested)} ${requested === 1 ? 'contract' : 'contracts'}${limit === null ? '' : ` at a maximum of ${cents(limit)} each`}`;
  const outcome = `${request} matched zero contracts.`;
  const behavior = tif === 'immediate_or_cancel' ? ' IOC does not leave the unfilled quantity waiting in the book.' : tif === 'fill_or_kill' ? ' FOK requires the full requested quantity to fill immediately.' : '';
  const unknown = 'The saved response does not establish whether the price moved or available size disappeared.';
  if (responseReason) return { title: 'Exchange reported a cancellation reason', summary: `${outcome} Exchange reason: ${responseReason.replace(/_/g, ' ')}.${behavior}`, basis: 'Exchange reason recorded', confirmedCause: true };
  if (limit !== null && bestAsk !== null && bestAsk > limit + 1e-9) return {
    title: 'The limit was below the quoted ask',
    summary: `${outcome} At decision, the best ask was ${cents(bestAsk)}—${cents(bestAsk - limit)} above your limit. That quote could not match your price without moving lower.${behavior}`,
    basis: 'Decision snapshot · exact exchange cause not returned', confirmedCause: false,
  };
  if (requested !== null && visibleAtLimit !== null && visibleAtLimit + 1e-9 < requested) return {
    title: visibleAtLimit === 0 ? 'No size was displayed at your limit' : 'Quoted size did not cover the full order',
    summary: `${outcome} Only ${quantity(visibleAtLimit)} contracts were displayed at your limit or better for ${quantity(requested)} requested, a shortfall of ${quantity(requested - visibleAtLimit)}. ${tif === 'immediate_or_cancel' ? 'IOC allows partial fills, so this snapshot alone does not explain why the confirmed fill was zero.' : 'This is the decision-time book, not the book at matching time.'}${behavior}`,
    basis: 'Decision snapshot · exact exchange cause not returned', confirmedCause: false,
  };
  if (requested !== null && visibleAtLimit !== null && visibleAtLimit >= requested) return {
    title: 'Enough size was displayed, but none matched',
    summary: `${outcome} The earlier book displayed ${quantity(visibleAtLimit)} contracts at your limit or better, enough to cover your request. ${limit !== null && bestAsk !== null && Math.abs(limit - bestAsk) < 1e-9 ? `Your limit equaled the ${cents(bestAsk)} ask; any increase above it would prevent a match. ` : ''}${unknown}${behavior}`,
    basis: 'Decision snapshot · exact exchange cause not returned', confirmedCause: false,
  };
  return { title: 'No contracts filled at the limit price', summary: `${outcome} ${unknown}${behavior}`, basis: 'Missing decision-book evidence', confirmedCause: false };
}
