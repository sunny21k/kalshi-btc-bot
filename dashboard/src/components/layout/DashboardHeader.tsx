import { Moon, RefreshCw, Square, Sun, ArrowUpRight } from 'lucide-react';
import type { ResultSync } from '../../types/dashboard';
import type { AppPage } from '../../types/navigation';
import { BRANDS } from '../../content/brands';
import { pageBrand } from '../../lib/navigation';
import { AppLink } from './AppLink';
import { BrandMark } from './BrandMark';
import { SubjectImage } from '../ui/SubjectImage';

type Props = {
  theme: string;
  onToggleTheme: () => void;
  sync?: ResultSync;
  syncRequestPending: boolean;
  stopRequestPending: boolean;
  onUpdateResults: () => void;
  onStopRefresh: () => void;
  activePage?: AppPage;
  dashboardReady?: boolean;
};

export function DashboardHeader({ theme, onToggleTheme, sync, syncRequestPending, stopRequestPending, onUpdateResults, onStopRefresh, activePage = 'bots', dashboardReady = true }: Props) {
  const area = pageBrand(activePage), brand = BRANDS[area];
  const context = area === 'sports' ? [
    { page: 'sports', href: '/sports', label: 'Sports home' },
    { page: 'nba', href: '/sports/nba', label: 'NBA research' },
  ] : area === 'trading' ? [
    { page: 'trading', href: '/trading', label: 'Trading home' },
    { page: 'bots', href: '/trading/bots', label: 'Bots' },
    { page: 'live', href: '/trading/live', label: 'Live market' },
    { page: 'info', href: '/trading/info', label: 'Info & FAQ' },
  ] : [];
  return <header className={`surface-header platform-header platform-header-${area}`}>
    <div className={`platform-topbar ${activePage === 'live' || area === 'sports' ? 'platform-topbar-wide' : ''}`}>
      <AppLink href={brand.href} aria-label={`${brand.name} home`} className="app-brand platform-wordmark"><BrandMark brand={area} size={29}/><span>{brand.name}</span></AppLink>
      <nav className="platform-domain-nav" aria-label="Research areas"><AppLink href="/" aria-current={activePage === 'home' ? 'page' : undefined}>Home</AppLink><AppLink href="/sports" aria-current={activePage === 'sports' ? 'page' : area === 'sports' ? 'true' : undefined}>Sports research</AppLink><AppLink href="/trading" aria-current={activePage === 'trading' ? 'page' : area === 'trading' ? 'true' : undefined}>Trading</AppLink></nav>
      <div className="platform-header-tools">
        <button onClick={onToggleTheme} className="surface-button platform-theme-button">{theme === 'dark' ? <Sun size={15}/> : <Moon size={15}/>} {theme === 'dark' ? 'Light' : 'Dark'}</button>
        {area === 'trading' && (activePage === 'bots' || sync?.running) && <button onClick={onUpdateResults} disabled={!dashboardReady || syncRequestPending || sync?.running} title="Update fills, fees, settlements, and P/L" className="surface-button platform-results-button"><RefreshCw size={15} className={syncRequestPending || sync?.running ? 'animate-spin' : ''}/>{syncRequestPending || sync?.running ? 'Updating...' : 'Update results'}</button>}
        {area === 'trading' && sync?.running && <button onClick={onStopRefresh} disabled={stopRequestPending || sync.stopping} title="Stop only the results refresh; keep saved updates" className="surface-button platform-results-button"><Square size={14}/>{stopRequestPending || sync.stopping ? 'Stopping...' : 'Stop refresh'}</button>}
      </div>
    </div>
    {context.length > 0 && <div className="platform-context-row"><span>{brand.label}</span><nav aria-label={`${brand.name} navigation`}>{context.map(item => <AppLink key={item.page} href={item.href} aria-current={activePage === item.page ? 'page' : undefined}>{item.page === 'nba' && <SubjectImage subject="basketball" size={15}/>}{item.label}</AppLink>)}</nav>{activePage === 'sports' && <AppLink className="platform-context-action" href="/sports/nba">Open NBA research <ArrowUpRight size={12}/></AppLink>}{activePage === 'trading' && <AppLink className="platform-context-action" href="/trading/bots">Open bots <ArrowUpRight size={12}/></AppLink>}</div>}
  </header>;
}
