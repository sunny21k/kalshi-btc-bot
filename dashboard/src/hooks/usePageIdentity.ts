import React from 'react';
import { BRANDS } from '../content/brands';
import { pageBrand } from '../lib/navigation';
import type { AppPage } from '../types/navigation';

const labels: Record<AppPage, string> = { home: 'Sports & market research', sports: 'Sports research', nba: 'NBA research workspace', trading: 'BTC research & trading', bots: 'Bots', live: 'Live market', info: 'Info & FAQ', 'not-found': 'Page not found' };

export function usePageIdentity(page: AppPage) {
  React.useEffect(() => {
    const brand = BRANDS[pageBrand(page)];
    document.title = `${brand.name} · ${labels[page]}`;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (description) description.content = brand.description;
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (icon) icon.href = brand.icon;
  }, [page]);
}
