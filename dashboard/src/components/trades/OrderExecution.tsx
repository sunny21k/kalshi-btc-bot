import { CheckCircle2, AlertTriangle, XCircle, CircleHelp } from 'lucide-react';
import type { TradeRow } from '../../types/trades';
import { executionEvidence, unfilledExplanation } from '../../lib/orderExecution';
import { orderExplanation } from '../../lib/decisionReasons';
import { fmtDateTime } from '../../utils/format';

export function OrderExecution({ row }: { row: TradeRow }) {
  const evidence = executionEvidence(row), explanation = orderExplanation(row);
  const { status, filled, requested } = evidence;
  const tone = status === 'FILLED' ? 'success' : status === 'REJECTED' ? 'error' : 'warning';
  const Icon = status === 'FILLED' ? CheckCircle2 : status === 'REJECTED' ? XCircle : status === 'UNKNOWN' ? CircleHelp : AlertTriangle;
  const quantity = (value: number | null) => value === null ? '?' : value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const value = (amount: number | null) => amount === null ? 'Not recorded' : `${(amount * 100).toFixed(2)}¢`;
  const diagnosis = status === 'UNFILLED' ? unfilledExplanation(evidence) : null;
  const exactTime = (stamp: string) => {
    const date = new Date(stamp);
    return Number.isFinite(date.getTime()) ? `${date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}.${String(date.getUTCMilliseconds()).padStart(3, '0')}` : 'Not recorded';
  };
  const heading = status === 'UNFILLED' ? 'Why this order stayed unfilled' : status === 'REJECTED' ? 'Why this order was rejected' : status === 'PARTIAL' ? 'Only part of this order filled' : status === 'UNKNOWN' ? 'This order needs verification' : 'Order execution';
  return <section className={`order-execution order-execution-${tone}`} aria-label="Order execution">
    <header><Icon size={23} aria-hidden="true" /><div><span className="order-outcome-label">{status === 'UNKNOWN' ? 'UNVERIFIED' : status}</span><h3>{heading}</h3></div><strong className="order-fill-count">{quantity(filled)} <span>/ {quantity(requested)} filled</span></strong></header>
    <p className="order-outcome-title">{explanation.title}</p><p className="order-outcome-summary">{explanation.summary}</p>
    <details className="order-technical-details" open={status !== 'UNFILLED'}><summary>Numbers &amp; timing</summary>
    {diagnosis && <p className="order-outcome-summary">{diagnosis.details}</p>}
    {diagnosis && <div className="order-cause-source"><span>{diagnosis.basis}</span><strong>{evidence.responseReason ? evidence.responseReason.replace(/_/g, ' ') : 'Exchange cancellation reason: not returned'}</strong></div>}
    {evidence.progress !== null && <div className="order-fill-track" role="meter" aria-label="Confirmed order fills" aria-valuemin={0} aria-valuemax={requested!} aria-valuenow={Math.min(filled!, requested!)} aria-valuetext={`${quantity(filled)} of ${quantity(requested)} contracts filled`}><span style={{ width: `${evidence.progress * 100}%` }} /></div>}
    <dl className="order-execution-facts"><div><dt>Requested contract</dt><dd>{row.side || 'Unknown'}</dd></div><div><dt>Limit per contract</dt><dd>{value(evidence.limit)}</dd></div><div><dt>Order behavior</dt><dd>{evidence.tifLabel}</dd></div></dl>
    {(evidence.bookAt || evidence.bestAsk !== null || evidence.visibleAtLimit !== null) && <div className="order-decision-book"><h4>Order book at decision</h4><dl className="order-execution-facts"><div><dt>Best {row.side} ask</dt><dd>{value(evidence.bestAsk)}</dd></div><div><dt>Displayed at your limit or better</dt><dd>{evidence.visibleAtLimit === null ? 'Not recorded' : `${quantity(evidence.visibleAtLimit)} contracts`}</dd></div><div><dt>Observed</dt><dd>{fmtDateTime(evidence.bookAt) || 'Not recorded'}</dd></div><div><dt>{evidence.priceHeadroom !== null && evidence.priceHeadroom < 0 ? 'Limit below ask by' : 'Price headroom above ask'}</dt><dd>{value(evidence.priceHeadroom === null ? null : Math.abs(evidence.priceHeadroom))}</dd></div><div><dt>Size shortfall at decision</dt><dd>{evidence.sizeShortfall === null ? 'Not recorded' : `${quantity(evidence.sizeShortfall)} contracts`}</dd></div><div><dt>Displayed / requested size</dt><dd>{evidence.coverage === null ? 'Not recorded' : `${evidence.coverage.toFixed(2)}×`}</dd></div></dl><p>This snapshot was taken before submission. It cannot prove which contracts remained available when the order reached the exchange.</p></div>}
    {status === 'UNFILLED' && <div className="order-recorded-timeline"><h4>Recorded timeline · New York</h4><ol><li><span>Quote snapshot</span><time dateTime={evidence.bookAt || undefined}>{exactTime(evidence.bookAt)}</time></li><li><span>Order logged</span><time dateTime={evidence.orderAt || undefined}>{exactTime(evidence.orderAt)}</time><small>{evidence.bookToOrderMs === null ? 'Interval not recorded' : `${evidence.bookToOrderMs} ms after snapshot`}</small></li><li><span>Exchange timestamp</span><time dateTime={evidence.exchangeAt || undefined}>{exactTime(evidence.exchangeAt)}</time><small>{evidence.bookToExchangeMs === null ? 'Interval not recorded' : `${evidence.bookToExchangeMs} ms after snapshot`}</small></li></ol><p>Intervals compare saved timestamps, not measured network latency. The matching-time book was not recorded.</p></div>}
    {status === 'UNKNOWN' && <p className="order-next-step">Use Update results to check exchange fills before treating this as a purchase or a failed order.</p>}
    {(evidence.exchangeStatus || evidence.responseReason || evidence.rawError || Object.keys(evidence.exchangeFacts).length > 0) && <details className="order-exchange-evidence" open={status === 'REJECTED'}><summary>Exchange response details</summary>{evidence.exchangeStatus && <p>Status: <code>{evidence.exchangeStatus}</code></p>}{evidence.responseReason && <p>Reason: {evidence.responseReason}</p>}{evidence.rawError && <p>{evidence.rawError}</p>}{Object.keys(evidence.exchangeFacts).length > 0 && <pre>{JSON.stringify(evidence.exchangeFacts, null, 2)}</pre>}</details>}
    </details>
  </section>;
}
