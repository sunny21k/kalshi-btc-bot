import React from 'react';

const examples = {
  21: [{ time: '10:11', side: 'NO', entry: '$0.85', status: 'Settled', profit: .14 }, { time: '11:26', side: 'YES', entry: '$0.82', status: 'Unfilled', profit: null }],
  22: [{ time: '09:41', side: 'YES', entry: '$0.80', status: 'Settled', profit: -.81 }, { time: '12:10', side: 'NO', entry: '$0.88', status: 'Settled', profit: .11 }],
  23: [{ time: '10:56', side: 'YES', entry: '$0.78', status: 'Settled', profit: .20 }, { time: '13:11', side: 'NO', entry: '$0.84', status: 'Pending', profit: null }],
};
export function DayLedgerDemo() {
  const [day, setDay] = React.useState<keyof typeof examples>(21);
  return <div className="home-ledger-demo">
    <header><span className="home-eyebrow">SAMPLE LEDGER / ONE-CONTRACT ORDERS</span><span>December 2026 · New York</span></header>
    <div className="home-ledger-split"><div className="home-mini-calendar"><div className="home-mini-weekdays">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((name, i) => <span key={i}>{name}</span>)}</div><div className="home-mini-days"><span aria-hidden="true"/>{Array.from({ length: 31 }, (_, i) => { const date = i + 1, available = date in examples; return <button type="button" key={date} disabled={!available} aria-label={`Show example trades for December ${date}`} aria-pressed={day === date} onClick={() => setDay(date as keyof typeof examples)}>{date}{available && <i/>}</button>; })}</div><p>Select an outlined date.</p></div>
      <div className="home-ledger-trades"><div className="home-ledger-title"><strong>Dec {day}</strong><span>All example orders</span></div><table><caption className="sr-only">Example trades for December {day}</caption><thead><tr><th>Time</th><th>Side</th><th>Entry</th><th>Status</th><th>Net P/L</th></tr></thead><tbody>{examples[day].map(row => <tr key={row.time}><td>{row.time}</td><td>{row.side}</td><td>{row.entry}</td><td>{row.status}</td><td className={row.profit === null ? '' : row.profit >= 0 ? 'money-positive' : 'money-negative'}>{row.profit === null ? '—' : `${row.profit >= 0 ? '+' : '−'}$${Math.abs(row.profit).toFixed(2)}`}</td></tr>)}</tbody></table><p>Unfilled and pending orders stay visible. Only completed results count toward P/L.</p></div>
    </div>
  </div>;
}
