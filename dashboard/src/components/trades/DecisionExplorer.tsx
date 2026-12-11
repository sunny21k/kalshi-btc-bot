import React from 'react';
import { TableSkeleton } from '../loading/Skeleton';
import { Search, RefreshCw, ChevronLeft, ChevronRight, ListFilter } from 'lucide-react';
import { fetchDecisions, fetchDecisionDetail, checkDecisionSettlement } from '../../api/dashboard';
import { BOT_NAMES } from '../../content/bots';
import { explainDecision, orderExplanation } from '../../lib/decisionReasons';
import type { DecisionMarket, DecisionResponse, DecisionDetail, DecisionState } from '../../types/decisions';
import { fmtDateTime, tableMoney } from '../../utils/format';
import { PopupCard } from '../layout/PopupCard';
import { TradeTable } from './TradeTable';
import { TickerLabel } from './TickerLabel';
import { DecisionReason } from './DecisionReason';
import { TradeDetails } from './TradeDetails';
import type { TradeRow } from '../../types/trades';

export const DECISION_STATES: Record<DecisionState, string> = { skipped: 'No entry recorded', signal: 'Entry observed · ledger unavailable', traded: 'Traded', unfilled: 'Unfilled', rejected: 'Rejected', unknown: 'Execution unverified' };
export function decisionBotName(id: string) {
  if (id.startsWith('legacy_')) return `Older ${id.endsWith('live') ? 'live' : 'paper'} · bot unknown`;
  return `${BOT_NAMES[id as keyof typeof BOT_NAMES] || id} · ${id.includes('live') ? 'Live' : 'Paper'}`;
}
const date = (stamp: number) => fmtDateTime(new Date(stamp * 1000).toISOString());
const price = (value: unknown) => value !== '' && value !== null && value !== undefined && Number.isFinite(Number(value)) ? tableMoney(String(value)) : '--';

export function DecisionExplorer() {
  const [bot, setBot] = React.useState('');
  const [status, setStatus] = React.useState('skipped');
  const [outcome, setOutcome] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [offset, setOffset] = React.useState(0);
  const [refresh, setRefresh] = React.useState(0);
  const [data, setData] = React.useState<DecisionResponse | null>(null);
  const [error, setError] = React.useState('');
  const [selected, setSelected] = React.useState<DecisionMarket | null>(null);
  React.useEffect(() => {
    const controller = new AbortController();
    let busy = false;
    setData(null); setError('');
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const query = new URLSearchParams({ botId: bot, status, outcome, search, offset: String(offset) });
        const result = await fetchDecisions(query, controller.signal);
        if (!controller.signal.aborted) { setData(result); setError(''); }
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load decision history'); }
      finally { busy = false; }
    };
    void load();
    const interval = window.setInterval(load, 5000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [bot, status, outcome, search, offset, refresh]);
  const filter = (set: (value: string) => void, value: string) => { set(value); setOffset(0); };
  return <div className="decision-explorer">
    <header className="explorer-heading"><div><h2>Skipped trades</h2><p>See what blocked an entry, what qualified, and how the market settled.</p></div>
      <button type="button" className="surface-button explorer-refresh" onClick={() => setRefresh(value => value + 1)}><RefreshCw size={14} className={data?.loading ? 'animate-spin' : ''} />Refresh</button></header>
    <section className="surface-card explorer-filters border" aria-label="Decision filters">
      <label><span>Bot</span><select value={bot} onChange={event => filter(setBot, event.target.value)}><option value="">All bots and older logs</option>{[...Object.keys(BOT_NAMES), 'legacy_paper', 'legacy_live'].map(id => <option value={id} key={id}>{decisionBotName(id)}</option>)}</select></label>
      <label><span>Entry status</span><select value={status} onChange={event => filter(setStatus, event.target.value)}><option value="">All entries and decisions</option>{Object.entries(DECISION_STATES).map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
      <label><span>Market result</span><select value={outcome} onChange={event => filter(setOutcome, event.target.value)}><option value="">All results</option><option value="YES">Settled YES</option><option value="NO">Settled NO</option><option value="unknown">Unavailable / conflicting</option></select></label>
      <label className="explorer-search"><span>Search market or recorded reason</span><div><Search size={14} /><input type="search" value={search} onChange={event => filter(setSearch, event.target.value)} placeholder="Ticker, momentum, spread…" /></div></label>
    </section>
    <p className="explorer-coverage">Repeated checks are grouped by bot and market. “No entry recorded” describes the available observations, not a complete market replay. Older shared logs cannot identify the exact bot. Results come from local settled records; no hypothetical profit is counted.</p>
    {error && <p role="alert" className="money-negative">{error}</p>}
    {data?.error && <p role="alert" className="money-negative">Index update: {data.error}</p>}
    {(!data || !data.ready) && <p role="status" className="explorer-progress">{error || data?.error ? 'Decision history is unavailable.' : `Preparing decision history${data?.progress?.observations ? ` · ${data.progress.observations.toLocaleString()} observations read` : '…'}`}</p>}
    {(!data || !data.ready) && !error && !data?.error && <TableSkeleton label="Loading decision history" />}
    {data?.ready && <>
      <div className="explorer-summary"><span>{data.total.toLocaleString()} matching bot/market records</span><span>{(data.counts.skipped || 0).toLocaleString()} no entry · {(data.counts.traded || 0).toLocaleString()} traded · {((data.counts.unfilled || 0) + (data.counts.rejected || 0)).toLocaleString()} unfilled / rejected{data.loading ? ' · Updating…' : ''}</span></div>
      <DecisionMarketTable rows={data.rows} onSelect={setSelected} />
      <div className="explorer-pagination"><span>{data.total ? offset + 1 : 0}–{Math.min(offset + data.rows.length, data.total)} of {data.total}</span><div><button className="surface-button" type="button" disabled={!offset} onClick={() => setOffset(Math.max(0, offset - 25))}><ChevronLeft size={14} />Previous</button><button className="surface-button" type="button" disabled={offset + 25 >= data.total} onClick={() => setOffset(offset + 25)}>Next<ChevronRight size={14} /></button></div></div>
    </>}
    {selected && <DecisionMarketDetails market={selected} onClose={() => setSelected(null)} />}
  </div>;
}

export function DecisionMarketTable({ rows, onSelect }: { rows: DecisionMarket[]; onSelect: (row: DecisionMarket) => void }) {
  return <TradeTable title="Market decisions" count={rows.length} variant="shadow"><thead><tr><th>Last observed</th><th>Bot / market</th><th>Entry status</th><th>Recorded reason</th><th>Result</th></tr></thead><tbody>{rows.map(row => {
    const explanation = row.order && ['unfilled', 'rejected', 'unknown'].includes(row.state) ? orderExplanation(row.order) : explainDecision(row.sample);
    return <tr key={`${row.botId}-${row.ticker}`} className="trade-row-clickable" onClick={() => onSelect(row)}><td className="table-time">{date(row.lastAt)}</td><td className="explorer-market"><button className="trade-detail-trigger" type="button" aria-label={`View ${row.ticker} decisions for ${decisionBotName(row.botId)}`} onClick={() => onSelect(row)}><TickerLabel value={row.ticker} /></button><small>{decisionBotName(row.botId)}</small></td><td>{DECISION_STATES[row.state]}</td><td className="explorer-reason"><strong>{explanation.title}</strong><small>{row.observationCount.toLocaleString()} recorded checks{row.tradeCount ? ` · ${row.tradeCount} orders / entries` : ''}</small></td><td>{row.result === 'YES' || row.result === 'NO' ? `${row.result} won` : row.result === 'CONFLICT' ? 'Conflicting records' : 'Not recorded'}</td></tr>;
  })}{!rows.length && <tr><td className="table-empty" colSpan={5}>No matching records. Try another filter.</td></tr>}</tbody></TradeTable>;
}

function DecisionMarketDetails({ market, onClose }: { market: DecisionMarket; onClose: () => void }) {
  const [data, setData] = React.useState<DecisionDetail | null>(null);
  const [error, setError] = React.useState('');
  const [trade, setTrade] = React.useState<TradeRow | null>(null);
  const [checking, setChecking] = React.useState(false);
  const [checkNotice, setCheckNotice] = React.useState('');
  React.useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const result = await fetchDecisionDetail(market.botId, market.ticker, controller.signal);
        if (!controller.signal.aborted) {
          setData(result);
          if (checking && result.settlementCheck && !result.settlementCheck.running) {
            setChecking(false);
            setCheckNotice(result.settlementCheck.error || (result.settlementCheck.result ? 'Market result updated.' : 'No final YES/NO result is available yet.'));
          }
        }
      } catch (error) { if (!controller.signal.aborted) { setError(error instanceof Error ? error.message : 'Could not load details'); setChecking(false); } }
    };
    void load();
    const interval = checking ? window.setInterval(load, 2000) : undefined;
    return () => { controller.abort(); if (interval) window.clearInterval(interval); };
  }, [market.botId, market.ticker, checking]);
  const check = async () => {
    setError(''); setCheckNotice('');
    try {
      const result = await checkDecisionSettlement(market.botId, market.ticker);
      if (result.running) setChecking(true);
      else setCheckNotice(result.error || (result.result ? `Settled ${result.result}` : 'No final result available. Check again shortly.'));
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not check settlement'); }
  };
  const result = data?.result || market.result;
  if (trade) return <TradeDetails row={trade} live={market.botId.includes('live')} botId={market.botId} onClose={() => setTrade(null)} />;
  return <PopupCard title="Market decisions" subtitle={`${decisionBotName(market.botId)} · ${market.ticker}`} closeLabel="Close market decisions" onClose={onClose} icon={<ListFilter size={20} />}>
    <div className="explorer-detail-summary"><strong>{DECISION_STATES[market.state]}</strong><span>{result === 'YES' || result === 'NO' ? `Settled ${result}` : 'Settlement unavailable or conflicting'}</span><p>Observed {date(market.firstAt)} – {date(market.lastAt)}</p></div>
    {!['YES', 'NO'].includes(result) && <div className="explorer-settlement"><button type="button" className="surface-button explorer-refresh" disabled={checking} onClick={check}><RefreshCw size={14} className={checking ? 'animate-spin' : ''} />{checking ? 'Checking settlement…' : 'Check market result'}</button><span>Reads the final result from Kalshi.</span></div>}
    {checkNotice && <p className="explorer-coverage" role="status">{checkNotice}</p>}
    {market.source === 'legacy' && <p className="explorer-coverage">This shared historical log identifies paper/live mode, but not the bot. It cannot establish whether another bot entered this market.</p>}
    {error && <p role="alert" className="money-negative">{error}</p>}
    {!data && !error && <TableSkeleton label="Loading recorded reasons" rows={3} />}
    {data?.trades?.map(row => <div className="explorer-order" key={row.trade_id}><button className="surface-button" type="button" onClick={() => setTrade(row)}>Open {market.botId.includes('live') ? 'order' : 'trade'} {row.trade_id.replace(/^(live|paper|scalp)-/, '').slice(0, 8)}</button>{market.botId.includes('live') && <DecisionReason explanation={orderExplanation(row)} label="Order execution" />}</div>)}
    {data?.groups?.map((group, index) => <section className="explorer-observation" key={index}>
      <div className="explorer-observation-heading"><strong>{group.sample.decision || 'Observation'}</strong><span>{group.count} observations · {date(group.firstAt)} – {date(group.lastAt)}</span></div>
      <DecisionReason explanation={explainDecision(group.sample)} />
      <dl className="explorer-sample"><div><dt>Time left at latest sample</dt><dd>{group.sample.seconds_remaining == null || group.sample.seconds_remaining === '' ? '--' : `${Number(group.sample.seconds_remaining).toFixed(0)}s`}</dd></div><div><dt>YES / NO ask</dt><dd>{price(group.sample.yes_ask)} / {price(group.sample.no_ask)}</dd></div><div><dt>BTC vs target</dt><dd>{price(group.sample.price_difference)}</dd></div></dl>
    </section>)}
  </PopupCard>;
}
