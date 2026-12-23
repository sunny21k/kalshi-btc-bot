import React from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '../../src/App';
import { dashboardFixture } from '../helpers/fixtures.mjs';
import './styles';

const query = new URLSearchParams(location.search);
const fixture = dashboardFixture();
const profits = [17, 26, -34, 21, 9, 45, -19, 31, 18, -12, 36, 27, -42, 19, 57, 24, -16, 13, 29, 37, -28, 41, 11, 23];
let cumulative = 0;
const days = profits.map((profit, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}`, profitLoss: String(profit), cumulative: String(cumulative += profit), trades: 4, profitable: profit > 0 ? 4 : 0, losing: profit < 0 ? 4 : 0, flat: 0, grossProfit: String(Math.max(0, profit)), grossLoss: String(Math.max(0, -profit)), invested: '300', fees: '1.2', peak: '0', trough: '0', drawdown: '0' }));
for (const key of ['paper', 'dualPaper', 'directionPaper', 'live', 'dualLive', 'noLive', 'scalp']) {
  fixture[key].performance = { timezone: 'America/New_York', dateBasis: 'entry', kind: key.includes('Live') || key === 'live' ? 'live' : 'paper', today: '2026-12-24', days, pending: 0, excluded: { invalidDate: 0, invalidProfitLoss: 0, duplicates: 0 } };
}
// This preview only returns local fixtures. Every command is blocked.
window.fetch = async (url, options) => {
  if (options?.method && options.method !== 'GET') throw new Error('Bot commands are disabled in the design preview');
  if (String(url) === '/api/stats') {
    if (query.has('loading')) return new Promise(() => {});
    await new Promise(resolve => setTimeout(resolve, 700));
    return new Response(JSON.stringify(fixture), { status: 200 });
  }
  if (String(url) === '/api/results/status') return new Response('{}', { status: 200 });
  throw new Error('No external requests in the design preview');
};
function Preview() {
  if (query.has('mobile')) return <iframe title="Mobile dashboard preview" src="/tests/visual/dashboard.html" style={{ display: 'block', width: 390, height: 820, border: '1px solid #506070', margin: '25px auto', borderRadius: 12 }} />;
  return <><div style={{ padding: '7px 24px', background: '#253f36', color: '#d9e7df', fontSize: 10 }}>Design preview · sample data · bot commands disabled</div><App /></>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
