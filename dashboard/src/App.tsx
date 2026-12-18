import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { BotWorkspace } from './components/bots/BotWorkspace';
import { InfoPage } from './components/info/InfoPage';
import { BotSidebar } from './components/layout/BotSidebar';
import { DashboardFooter } from './components/layout/DashboardFooter';
import { DashboardHeader } from './components/layout/DashboardHeader';
import { AppLink } from './components/layout/AppLink';
import { ResultSyncStatus } from './components/results/ResultSyncStatus';
import { useBotActions } from './hooks/useBotActions';
import { useDashboardData } from './hooks/useDashboardData';
import { useResultSync } from './hooks/useResultSync';
import { useTheme } from './hooks/useTheme';
import { useAppNavigation } from './hooks/useAppNavigation';
import type { TabId } from './types/bots';
import { DashboardSkeleton, LiveRoomSkeleton } from './components/loading/Skeleton';
import { StartBotDialog } from './components/bots/StartBotDialog';
import { LandingPage } from './components/home/LandingPage';
const LiveRoom = React.lazy(() => import('./components/live/LiveRoom').then(module => ({ default: module.LiveRoom })));

export function App() {
  const location = useAppNavigation();
  const { data, updated, load, setResultSync, loadError } = useDashboardData(location.page === 'bots');
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = React.useState<TabId>('btc15_paper');
  const { botAction, actionError, confirmation, confirmStart, cancelStart, pendingAction } = useBotActions(data?.bots ?? [], load);
  const { syncRequestPending, stopRequestPending, refreshError, updateResults, stopResultsRefresh } =
    useResultSync(data?.resultSync, setResultSync, load);

  return (
    <div className="app-shell min-h-screen">
      {confirmation && <StartBotDialog review={confirmation} onConfirm={() => void confirmStart()} onCancel={cancelStart} />}
      <DashboardHeader
        theme={theme}
        onToggleTheme={toggleTheme}
        sync={data?.resultSync}
        activePage={location.page}
        dashboardReady={!!data}
        syncRequestPending={syncRequestPending}
        stopRequestPending={stopRequestPending}
        onUpdateResults={updateResults}
        onStopRefresh={stopResultsRefresh}
      />
      {location.page === 'home' && <LandingPage />}
      {location.page === 'live' && <main className="live-room-frame"><React.Suspense fallback={<LiveRoomSkeleton />}><LiveRoom /></React.Suspense><DashboardFooter updated="" showUpdates={false} /></main>}
      {location.page === 'info' && (
        <main className="info-frame mx-auto max-w-[1180px]">
          <InfoPage section={location.section} />
          <DashboardFooter updated={updated} showUpdates={false} />
        </main>
      )}
      {location.page === 'bots' && data && (
        <main id="bots" className="dashboard-frame mx-auto max-w-[1180px]">
          <h1 className="sr-only">Bot dashboard</h1>
          <BotSidebar active={activeTab} onChange={setActiveTab} data={data} />
          <section className="dashboard-content">
            {loadError && <p className="money-negative text-xs" role="status">Connection update: {loadError}. Retrying automatically.</p>}
            {actionError && (
              <div role="alert" className="money-negative flex items-center gap-2 text-sm">
                <AlertTriangle size={16} className="shrink-0" /> {actionError}
              </div>
            )}
            <ResultSyncStatus sync={data.resultSync} pending={syncRequestPending} error={refreshError} />
            <BotWorkspace key={activeTab} active={activeTab} data={data} onAction={botAction} onSettingsSaved={load} pendingAction={pendingAction} />
            <DashboardFooter updated={updated} />
          </section>
        </main>
      )}
      {location.page === 'bots' && !data && (
        <main id="bots">
          {loadError && <div className="dashboard-loading mx-auto max-w-[1180px]" role="alert"><h2>Waiting for the bot server</h2><p>{loadError}</p><AppLink className="info-text-link" href="/info">Open Info & FAQ</AppLink></div>}
          <DashboardSkeleton stalled={!!loadError} />
        </main>
      )}
    </div>
  );
}
