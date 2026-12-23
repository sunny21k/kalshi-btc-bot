import React from 'react';
import { createRoot } from 'react-dom/client';
import { LiveRoomView } from '../../src/components/live/LiveRoom';
import { DashboardHeader } from '../../src/components/layout/DashboardHeader';
import { dashboardFixture } from '../helpers/fixtures.mjs';
import '../../src/styles/index.css';
import './styles';

const start = Date.parse('2026-12-13T20:45:00Z'), now = start + 690000, ticker = 'KXBTC15M-26DEC131600-00';
const points = Array.from({ length: 231 }, (_, index) => ({ time: start + index * 3000,
  btcPrice: 81980 + index * .45 + Math.sin(index / 12) * 24 + Math.sin(index / 3.5) * 6,
  yesBid: .47 + index * .0017 + Math.sin(index / 18) * .04, yesAsk: .48 + index * .0017 + Math.sin(index / 18) * .04,
  noBid: .52 - index * .0017 - Math.sin(index / 18) * .04, noAsk: .53 - index * .0017 - Math.sin(index / 18) * .04,
  ticker, source: 'room' }));
const level = (price, index) => ({ price, quantity: [143, 290, 110, 466, 84, 118, 302, 160][index] });
const bots = dashboardFixture().bots.map((bot, index) => ({ id: bot.id, mode: bot.mode, runtime: { ...bot.runtime,
  processAlive: index < 2 || index === 4, state: index < 2 || index === 4 ? 'healthy' : 'stopped',
  market: { ticker }, decision: { action: index === 4 ? 'SUBMITTED' : 'WAIT', reason: index === 4 ? 'Order attempt recorded; see recent orders for its fill status' : index === 0 ? 'Already traded this market; waiting for the next 15-minute market' : 'recent BTC momentum does not confirm UP' },
} }));
const row = { trade_id: 'live-preview-one', ticker, timestamp: new Date(start + 540000).toISOString(), side: 'YES', entry_price: '.84',
  entry_btc_price: '82064', filled_count: '100', submitted_count: '100', contracts: '100', fill_status: 'FILLED', fill_cost: '84', fees_paid: '.94',
  profit_loss: '', entry_reason: 'Strong entry rule passed', strategy_name: 'strong_5m_50', actual_result: '' };
const data = { generatedAt: now, state: 'live', pollSeconds: 2,
  market: { ticker, title: 'Bitcoin price above the target at 4:00 PM?', openAt: start, closeAt: start + 900000, targetPrice: 82000 },
  btc: { price: points[points.length - 1].btcPrice, at: now, ageSeconds: 0 },
  book: { at: now, ageSeconds: 0, yesBid: .88, yesAsk: .89, noBid: .11, noAsk: .12, spread: .01,
    yesBids: Array.from({ length: 8 }, (_, index) => level(.88 - index * .01, index)), yesAsks: Array.from({ length: 8 }, (_, index) => level(.89 + index * .01, index)),
    noBids: Array.from({ length: 8 }, (_, index) => level(.11 - index * .01, index)), noAsks: Array.from({ length: 8 }, (_, index) => level(.12 + index * .01, index)) },
  points, seedSource: 'btc15_dual_paper', errors: {}, bots,
  trades: [{ botId: 'btc15_dual_live', mode: 'live', row }, { botId: 'btc15_dual_paper', mode: 'paper', row: { ...row, trade_id: 'paper-preview-one', cost: '84', timestamp: new Date(start + 542000).toISOString() } },
    { botId: 'scalp_paper', mode: 'paper', row: { ...row, trade_id: 'scalp-preview-one', timestamp: new Date(start + 350000).toISOString(), event: 'CLOSE', side: 'NO', contracts: '1', entry_price: '.35', exit_price: '.38', profit_loss: '.03', entry_reason: '', reason: 'trailing giveback' } }],
};
// The preview has no market-data connection and cannot submit any bot commands.
window.fetch = async () => { throw new Error('Preview does not make network requests'); };
function Preview() {
  const [theme, setTheme] = React.useState('dark');
  React.useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  return <><DashboardHeader activePage="live" theme={theme} onToggleTheme={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} /><main className="live-room-frame"><p className="muted-text" style={{ fontSize: 10, marginBottom: 15 }}>Isolated preview · sample data</p><LiveRoomView data={data} now={now} /></main></>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
