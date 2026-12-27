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
import { usePageIdentity } from './hooks/usePageIdentity';
import { pageBrand } from './lib/navigation';
import { BRANDS } from './content/brands';
import type { TabId } from './types/bots';
import { DashboardSkeleton, LiveRoomSkeleton } from './components/loading/Skeleton';
import { StartBotDialog } from './components/bots/StartBotDialog';
import { LandingPage } from './components/home/LandingPage';
const LiveRoom = React.lazy(() => import('./components/live/LiveRoom').then(module => ({ default: module.LiveRoom })));
const SportsLandingPage = React.lazy(() => import('./components/sports/SportsLandingPage').then(module => ({ default: module.SportsLandingPage })));
const NbaResearchPage = React.lazy(() => import('./components/sports/NbaResearchPage').then(module => ({ default: module.NbaResearchPage })));
const TradingLandingPage = React.lazy(() => import('./components/trading/TradingLandingPage').then(module => ({ default: module.TradingLandingPage })));

function PageLoading({ label }: { label: string }) {
  return <main className="platform-page-loading" role="status" aria-busy="true"><h1>{label}</h1><div className="platform-loading-lines" aria-hidden="true"><span/><span/><span/></div></main>;
}

export function App() {
  const location = useAppNavigation();
  usePageIdentity(location.page);
  const { data, updated, load, setResultSync, loadError } = useDashboardData(location.page === 'bots');
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = React.useState<TabId>('btc15_paper');
  const { botAction, actionError, confirmation, confirmStart, cancelStart, pendingAction } = useBotActions(data?.bots ?? [], load);
  const { syncRequestPending, stopRequestPending, refreshError, updateResults, stopResultsRefresh } =
    useResultSync(data?.resultSync, setResultSync, load);

  return (
    <div className={`app-shell area-${pageBrand(location.page)} min-h-screen`}>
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
      {location.page === 'sports' && <React.Suspense fallback={<PageLoading label="Loading sports research"/>}><SportsLandingPage/></React.Suspense>}
      {location.page === 'nba' && <React.Suspense fallback={<PageLoading label="Loading NBA research"/>}><NbaResearchPage/></React.Suspense>}
      {location.page === 'trading' && <React.Suspense fallback={<PageLoading label="Loading trading research"/>}><TradingLandingPage/></React.Suspense>}
      {location.page === 'not-found' && <main className="platform-not-found"><span className="home-eyebrow">{BRANDS.hub.name.toUpperCase()} / PAGE NOT FOUND</span><h1>Choose a research area.</h1><p>This page does not exist. Open Sports research or Trading to continue.</p><div><AppLink href="/sports">Sports research</AppLink><AppLink href="/trading">Trading</AppLink><AppLink href="/">Back to home</AppLink></div></main>}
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
          {loadError && <div className="dashboard-loading mx-auto max-w-[1180px]" role="alert"><h2>Waiting for the bot server</h2><p>{loadError}</p><AppLink className="info-text-link" href="/trading/info">Open Info & FAQ</AppLink></div>}
          <DashboardSkeleton stalled={!!loadError} />
        </main>
      )}
    </div>
  );
}
