import React from 'react';
import { createRoot } from 'react-dom/client';
import { DecisionExplorer } from '../../src/components/trades/DecisionExplorer';
import '../../src/styles/index.css';
import './styles';

const reason = 'Strong entry: NO ask outside allowed price band';
const check = (key, label, state, actual, expected) => ({ key, label, state, actual, expected });
const sample = { timestamp: '2026-12-13T20:55:50Z', decision: 'WAIT', reason, side: 'NO', seconds_remaining: 250, yes_ask: '.03', no_ask: '.98', price_difference: '-61.32',
  rule_evaluation: { reason, selectedRuleId: 'strong', rules: [{ id: 'strong', name: 'Strong entry' }],
    checks: [check('spread', 'Spread', 'pass', '1c', 'At most 3c')], rows: [{ ruleId: 'strong', selected: true, checks: [check('distance', 'BTC distance', 'pass', '$61.32', 'At least $50'), check('price', 'Entry price', 'fail', '98c', '80c to 92c')] }] } };
const rows = [
  { botId: 'btc15_dual_paper', ticker: 'KXBTC15M-26DEC131600-00', firstAt: 1797195000, lastAt: 1797195350, observationCount: 68, state: 'skipped', result: 'NO', sample, tradeCount: 0, source: 'recorded' },
  { botId: 'btc15_dual_live', ticker: 'KXBTC15M-26DEC131545-45', firstAt: 1797194100, lastAt: 1797194450, observationCount: 45, state: 'unfilled', result: 'YES', sample: { ...sample, reason: 'Strong rule passed', decision: 'BUY YES', rule_evaluation: null }, tradeCount: 1, source: 'recorded', order: { fill_status: 'UNFILLED', filled_count: '0', submitted_count: '123' } },
  { botId: 'legacy_paper', ticker: 'KXBTC15M-26DEC131530-30', firstAt: 1797193200, lastAt: 1797193550, observationCount: 91, state: 'skipped', result: '', sample: { ...sample, reason: 'recent BTC momentum does not confirm DOWN', rule_evaluation: null }, tradeCount: 0, source: 'legacy' },
];
// This isolated preview cannot reach an exchange or control bots.
window.fetch = async (input, options) => {
  const url = new URL(String(input), window.location.origin);
  const selected = rows.find(row => row.ticker === url.searchParams.get('ticker')) || rows[0];
  let response;
  if (url.pathname === '/api/decisions/settlement') response = { running: false, result: 'NO' };
  else if (url.pathname === '/api/decisions' && url.searchParams.has('ticker')) response = { ready: true, result: selected.result, trades: [], groups: [{ firstAt: selected.firstAt, lastAt: selected.lastAt, count: selected.observationCount, sample: selected.sample }] };
  else if (url.pathname === '/api/decisions' && !options?.method) {
    const filtered = rows.filter(row => (!url.searchParams.get('botId') || url.searchParams.get('botId') === row.botId) && (!url.searchParams.get('status') || url.searchParams.get('status') === row.state) && (!url.searchParams.get('outcome') || url.searchParams.get('outcome') === row.result) && (!url.searchParams.get('search') || `${row.ticker} ${row.sample.reason}`.toLowerCase().includes(url.searchParams.get('search').toLowerCase())));
    response = { ready: true, loading: false, rows: filtered, total: filtered.length, counts: { skipped: 2, unfilled: 1 }, offset: 0, limit: 25 };
  } else throw new Error('Preview request not supported');
  return new Response(JSON.stringify(response), { headers: { 'Content-Type': 'application/json' } });
};
function Preview() {
  const [dark, setDark] = React.useState(true);
  React.useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);
  return <main style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px' }}><button className="surface-button" style={{ marginBottom: 20, padding: '8px 12px' }} onClick={() => setDark(value => !value)}>Switch to {dark ? 'light' : 'dark'}</button><DecisionExplorer /></main>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
