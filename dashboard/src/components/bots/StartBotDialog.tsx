import React from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { botDisplayName } from '../../content/bots';
import { pricePercent } from '../../lib/entryPrices';
import type { StartReview } from '../../lib/botActions';

export function StartBotDialog({ review, onConfirm, onCancel }: { review: StartReview; onConfirm: () => void; onCancel: () => void }) {
  const dialog = React.useRef<HTMLDialogElement>(null);
  const cancel = React.useRef<HTMLButtonElement>(null);
  const title = React.useId(), description = React.useId();
  const cap = review.dailyLimit ?? String(review.bot.dailyLiveOrderLimit ?? '');
  const rules = review.bot.settings?.entryRules.filter(rule => rule.enabled) ?? [];
  const range = review.range === undefined ? review.bot.entryPriceRange : review.range;
  React.useEffect(() => {
    const element = dialog.current, previous = document.activeElement;
    element?.showModal();
    cancel.current?.focus({ preventScroll: true });
    return () => { element?.close(); if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={dialog} className="start-bot-dialog" aria-labelledby={title} aria-describedby={description}
    onCancel={event => { event.preventDefault(); onCancel(); }} onClick={event => { if (event.target === dialog.current) { const bounds = event.currentTarget.getBoundingClientRect(); if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onCancel(); } }}>
    <header><div><span className="start-dialog-eyebrow">LIVE TRADING</span><h2 id={title}>Start {botDisplayName(review.bot)}?</h2></div><button type="button" onClick={onCancel} aria-label="Close start confirmation"><X size={18} /></button></header>
    <div className="start-dialog-body"><p id={description}>This bot will place real orders in your Kalshi account using the settings below.</p>
      <div className="start-dialog-budget"><span>Entry budget</span><strong>${Number(review.budget ?? review.bot.tradeBudget ?? 1).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<small>per trade, before fees</small></strong></div>
      <dl className="start-dialog-facts"><div><dt>Daily order limit · UTC</dt><dd>{cap === '0' ? 'No daily cap' : `${cap} attempts across live bots`}</dd></div><div><dt>Order size</dt><dd>Whole contracts, rounded down to budget</dd></div></dl>
      <div className="start-dialog-rules"><h3>Entry rules <span>{rules.length} enabled</span></h3>{rules.length ? <ol>{rules.map(rule => <li key={rule.id}><div><strong>{rule.name}</strong><span>{rule.side === 'BOTH' ? 'YES / NO' : rule.side}</span></div><p>Within {rule.maxMinutesLeft} min · BTC ≥ ${rule.minBtcDistance} from target · {pricePercent((range ?? rule.priceRange).min)}–{pricePercent((range ?? rule.priceRange).max)}¢{rule.requireDirection ? ' · 3 matching moves' : ''}</p></li>)}</ol> : <p>No enabled rules. This bot will wait.</p>}</div>
      <p className="start-dialog-note">One attempt per market. Exchange fees are additional. No daily loss stop. Stopping the bot does not close existing positions.</p>
    </div><footer><button ref={cancel} type="button" className="surface-button" autoFocus onClick={onCancel}>Cancel</button><button type="button" className="live-button" onClick={onConfirm}>Start live bot <ArrowUpRight size={15} /></button></footer>
  </dialog>;
}
