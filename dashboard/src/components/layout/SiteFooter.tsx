import { BRANDS, type BrandKey } from '../../content/brands';
import { AppLink } from './AppLink';
import { BrandMark } from './BrandMark';
import { DashboardFooter } from './DashboardFooter';

export function SiteFooter({ brand = 'hub' }: { brand?: BrandKey }) {
  const identity = BRANDS[brand];
  return <><footer className="site-footer"><div><AppLink href={identity.href} className="site-footer-wordmark"><BrandMark brand={brand} size={29}/><strong>{identity.name}</strong></AppLink><p>{identity.description}</p><small>{brand === 'sports' ? 'NBA data via ESPN. Rosters are not confirmed lineups. Comparison lines are not sportsbook quotes.' : brand === 'trading' ? 'Independent software. Not affiliated with Kalshi. Trading can result in losses.' : 'Independent research tools for sports and financial markets.'}</small></div><nav aria-label="Site footer"><AppLink href="/">{BRANDS.hub.name} home</AppLink><AppLink href="/sports">Sports research</AppLink><AppLink href="/trading">Trading research</AppLink></nav></footer><DashboardFooter updated="" showUpdates={false}/></>;
}
