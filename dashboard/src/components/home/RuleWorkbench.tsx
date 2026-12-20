import React from 'react';

export function RuleWorkbench() {
  const [ask, setAsk] = React.useState(85);
  const passed = ask >= 80 && ask <= 92;
  return <div className="home-rule-workbench">
    <header><strong>15m NO Only</strong><span>ILLUSTRATION · PAPER MODE</span></header>
    <div className="home-rule-caption"><span>Strong entry</span><span>Enabled · example</span></div>
    <table><caption className="sr-only">Example entry checks</caption><thead><tr><th>Check</th><th>Observed</th><th>Required</th></tr></thead><tbody><tr><th>Time remaining</th><td>04:32</td><td>≤ 05:00</td></tr><tr><th>BTC below target</th><td>$55.50</td><td>≥ $50.00</td></tr><tr><th>NO ask</th><td>${(ask / 100).toFixed(2)}</td><td>$0.80–0.92</td></tr></tbody></table>
    <label className="home-rule-input">Change the example ask <output>{ask}¢</output><input type="range" min="60" max="99" value={ask} aria-label="Example NO ask in cents" onChange={event => setAsk(Number(event.target.value))}/></label>
    <div className="home-rule-verdict" data-passed={passed}><span className="home-verdict-mark"/>{passed ? 'Inside the example price range' : 'Outside the example price range'}</div><footer>This demo does not change bot settings or place orders.</footer>
  </div>;
}
