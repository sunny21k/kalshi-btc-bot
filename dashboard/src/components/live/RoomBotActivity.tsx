import type { LiveRoomData } from '../../types/liveRoom';
import { BOT_NAMES } from '../../content/bots';
import { explainDecision } from '../../lib/decisionReasons';
import { AppLink } from '../layout/AppLink';

export function RoomBotActivity({ data, mode }: { data: LiveRoomData | null; mode: string }) {
  const bots = (data?.bots ?? []).filter(bot => !mode || bot.mode === mode);
  return <section className="room-bots room-panel" aria-label="Bot activity in the live room"><header className="room-panel-heading"><h2>Bot activity</h2><AppLink href="/trading/bots">Manage</AppLink></header>
    {bots.map(bot => {
      const runtime = bot.runtime, decision = runtime.decision;
      const sameMarket = !!data?.market && runtime.market?.ticker === data.market.ticker;
      const explanation = explainDecision({ decision: decision?.action, reason: decision?.reason, side: decision?.side, strategy_name: decision?.strategy, rule_evaluation: runtime.ruleEvaluation });
      const label = !runtime.processAlive ? 'Stopped' : runtime.state === 'stale' ? 'Stale' : runtime.state === 'degraded' ? 'Needs attention' : 'Running';
      return <article className="room-bot" key={bot.id}><div className="room-bot-title"><strong>{BOT_NAMES[bot.id as keyof typeof BOT_NAMES] || bot.id}</strong><span><i className={runtime.processAlive && runtime.state === 'healthy' ? 'room-dot-live' : ''} />{label}</span></div><div className="room-bot-mode">{bot.mode === 'live' ? 'Real money' : 'Paper'}</div>
        <p title={decision?.reason}>{!runtime.processAlive ? 'Bot is stopped.' : !sameMarket ? 'Waiting for an observation of this market.' : `${runtime.state === 'stale' ? 'Last decision: ' : ''}${explanation.title}`}</p>
        {runtime.processAlive && sameMarket && decision && <small>{explanation.summary}</small>}
      </article>;
    })}
    {!bots.length && <p className="room-empty">Bot activity appears when the server connects.</p>}
  </section>;
}
