import React from 'react';
import { createRoot } from 'react-dom/client';
import { RuleMonitor } from '../../src/components/bots/RuleMonitor';
import { botPreferences, dashboardFixture } from '../helpers/fixtures.mjs';
import '../../src/styles/index.css';

const preferences = botPreferences('btc15_dual_paper');
const rules = preferences.entryRules;
const check = (key, label, state, actual, expected) => ({ key, label, state, actual, expected });
const fixture = dashboardFixture().bots.find(bot => bot.id === 'btc15_dual_paper');
fixture.settings = preferences;
fixture.runtime = { processAlive: true, state: 'healthy', settings: { entryRules: structuredClone(rules) }, staleAfterSeconds: 3600,
  market: { ticker: 'PREVIEW-BTC-MARKET' }, decision: { action: 'WAIT', reason: 'NO ask outside allowed price band' },
  ruleEvaluation: { at: new Date().toISOString(), ticker: 'PREVIEW-BTC-MARKET', rules: structuredClone(rules),
    selectedRuleId: rules[0].id, decision: 'WAIT', reason: 'Strong entry: NO ask outside allowed price band',
    checks: [check('cutoff', 'Entry cutoff', 'pass', '190s', 'More than 30s'), check('spread', 'Spread', 'pass', '1c', 'At most 3c')],
    rows: rules.map((rule, index) => ({ ruleId: rule.id, selected: index === 0, matched: true, checks: [
      check('time', 'Time remaining', 'pass', '3.17 min', `At most ${rule.maxMinutesLeft} min`),
      check('distance', 'BTC distance', 'pass', '$62.34', `At least $${rule.minBtcDistance}`),
      check('side', 'Bought side', 'pass', 'NO', 'BOTH'),
      ...(index === 0 ? [check('confirmations', 'Distance confirmation', 'pass', '3 polls', 'At least 3 consecutive polls'),
        check('momentum', 'BTC momentum', 'pass', 'Confirmed', 'DOWN'),
        check('direction', 'Consecutive direction', 'skip', 'Off', '3 consecutive moves for NO'),
        check('price', 'Entry price', 'fail', '98c', '75c to 92c')] : []),
    ] })),
  },
};

function Preview() {
  const [bot, setBot] = React.useState(fixture);
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => {
    const original = window.fetch;
    window.fetch = async (url, options) => {
      if (url !== '/api/bots/settings') throw new Error('Preview does not send API requests');
      const body = JSON.parse(String(options?.body));
      setBot(current => ({ ...current, settings: body.settings }));
      setSaved(true);
      return new Response(JSON.stringify({ ok: true, settings: body.settings }), { headers: { 'Content-Type': 'application/json' } });
    };
    return () => { window.fetch = original; };
  }, []);
  return <main style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 16px' }}>
    <header style={{ display: 'flex', justifyContent: 'space-between', gap: 16, marginBottom: 24 }}>
      <h1 style={{ fontSize: 18, fontWeight: 600 }}>Rule builder preview</h1>
      <label>Theme <select aria-label="Preview theme" defaultValue="dark" onChange={event => { document.documentElement.dataset.theme = event.target.value; }}><option value="dark">Dark</option><option value="light">Light</option></select></label>
    </header>
    <RuleMonitor bot={bot} />
    {saved && <p role="status" style={{ marginTop: 16 }}>Preview settings saved locally.</p>}
  </main>;
}

createRoot(document.getElementById('root')!).render(<Preview />);
