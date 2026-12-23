import type { AppLocation, AppPage, InfoSection } from '../types/navigation';
import type { BrandKey } from '../content/brands';

export const INFO_SECTIONS: Array<{ id: InfoSection; label: string }> = [
  { id: 'overview', label: 'Getting started' },
  { id: 'bots', label: 'Bot guide' },
  { id: 'faq', label: 'Common questions' },
  { id: 'updates', label: 'What\'s new' },
];

export function readAppLocation(pathname: string): AppLocation {
  const segments = pathname.replace(/^\/+|\/+$/g, '').split('/');
  let [page, section] = segments;
  if (!page || page === 'home') return { page: 'home', section: 'overview' };
  if (page === 'sports') return { page: segments.length === 1 ? 'sports' : section === 'nba' && segments.length === 2 ? 'nba' : 'not-found', section: 'overview' };
  if (page === 'trading') {
    if (segments.length === 1) return { page: 'trading', section: 'overview' };
    [page, section] = segments.slice(1);
    if (!['bots', 'live', 'info'].includes(page) || (page !== 'info' && segments.length !== 2) || segments.length > 3) return { page: 'not-found', section: 'overview' };
  }
  if (page === 'live' || page === 'bots') return { page: segments.length === (segments[0] === 'trading' ? 2 : 1) ? page : 'not-found', section: 'overview' };
  if (page !== 'info') return { page: 'not-found', section: 'overview' };
  return { page: 'info', section: INFO_SECTIONS.some(item => item.id === section) ? section as InfoSection : 'overview' };
}

export function pageBrand(page: AppPage): BrandKey {
  return page === 'sports' || page === 'nba' ? 'sports' : ['trading', 'bots', 'live', 'info'].includes(page) ? 'trading' : 'hub';
}
