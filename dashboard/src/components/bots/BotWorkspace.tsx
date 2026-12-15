import type { BotAction, TabId } from '../../types/bots';
import type { DashboardStats } from '../../types/dashboard';
import { BOT_NAMES } from '../../content/bots';
import { BotControl } from './BotControl';
import { BotDiagnostics } from './BotDiagnostics';
import { RuleMonitor } from './RuleMonitor';
import { RiskNotes } from './RiskNotes';
import { BotPerformance } from '../performance/BotPerformance';
import { BucketTable } from '../stats/BucketTable';
import { CountTable } from '../stats/CountTable';
import { ScalpPanel } from '../stats/ScalpPanel';
import { TradePanel } from '../stats/TradePanel';
import { RecentTrades } from '../trades/RecentTrades';
import { ScalpTrades } from '../trades/ScalpTrades';
import { DecisionExplorer } from '../trades/DecisionExplorer';
import type { PendingAction } from '../../lib/botActions';

export function BotWorkspace({ active, data, onAction, onSettingsSaved, pendingAction }: { active: TabId; data: DashboardStats; onAction: BotAction; onSettingsSaved?: () => Promise<void>; pendingAction?: PendingAction }) {
  const botById = Object.fromEntries((data.bots ?? []).map((bot) => [bot.id, bot]));

  if (active === 'btc15_paper' || active === 'btc15_dual_paper' || active === 'btc15_direction_paper') {
    const stats = active === 'btc15_direction_paper' ? data.directionPaper : active === 'btc15_dual_paper' ? data.dualPaper : data.paper;
    const title = `${BOT_NAMES[active]} paper trading`;
    return (
      <div className="bot-workspace grid gap-3">
        <BotPerformance key={active} data={stats.performance} botId={active} />
        <div className="bot-overview">
          <BotControl key={active} bot={botById[active]} onAction={onAction} onSettingsSaved={onSettingsSaved} pendingAction={pendingAction} />
          <BotDiagnostics runtime={botById[active]?.runtime} />
          <TradePanel title={title} stats={stats} />
        </div>
        <RuleMonitor key={`rules-${active}`} bot={botById[active]} onSaved={onSettingsSaved} />
        <RecentTrades title="Recent Paper Trades" rows={stats.recent} botId={active} />
        <BucketTable title="Paper by Strategy" buckets={stats.byStrategy} />
      </div>
    );
  }

  if (active === 'btc15_live' || active === 'btc15_dual_live' || active === 'btc15_no_live') {
    const stats = active === 'btc15_no_live' ? data.noLive : active === 'btc15_dual_live' ? data.dualLive : data.live;
    return (
      <div className="bot-workspace grid gap-3">
        <BotPerformance key={active} data={stats.performance} botId={active} />
        <div className="bot-overview">
          <BotControl key={active} bot={botById[active]} onAction={onAction} onSettingsSaved={onSettingsSaved} pendingAction={pendingAction} />
          <BotDiagnostics runtime={botById[active]?.runtime} />
          <TradePanel title={`${BOT_NAMES[active]} live trading`} stats={stats} live />
        </div>
        <RuleMonitor key={`rules-${active}`} bot={botById[active]} onSaved={onSettingsSaved} />
        <RecentTrades title="Recent Live Orders" rows={stats.recent} live botId={active} />
        <BucketTable title="Live by Strategy" buckets={stats.byStrategy} />
        <RiskNotes dailyLimit={botById[active]?.dailyLiveOrderLimit} />
      </div>
    );
  }

  if (active === 'scalp_paper') {
    return (
      <div className="bot-workspace grid gap-3">
        <BotPerformance key={active} data={data.scalp.performance} botId={active} />
        <div className="bot-overview">
          <BotControl bot={botById.scalp_paper} onAction={onAction} onSettingsSaved={onSettingsSaved} pendingAction={pendingAction} />
          <BotDiagnostics runtime={botById.scalp_paper?.runtime} />
          <ScalpPanel stats={data.scalp} />
        </div>
        <ScalpTrades rows={data.scalp.recent} />
        <CountTable title="Scalp Reasons" rows={data.scalp.byReason} />
      </div>
    );
  }

  return <DecisionExplorer />;
}
