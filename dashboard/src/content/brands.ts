export type BrandKey = 'hub' | 'sports' | 'trading';

export const BRANDS = {
  hub: { name: 'Crossline', href: '/', label: 'Sports & market research', icon: '/brands/crossline.svg', description: 'A shared home for sports research and BTC trading tools.' },
  sports: { name: 'Baseline', href: '/sports', label: 'Sports research', icon: '/brands/baseline.svg', description: 'Sports research, starting with NBA player logs and prop-line comparisons.' },
  trading: { name: 'Marketdesk', href: '/trading', label: 'Market research & trading', icon: '/brands/marketdesk.svg', description: 'Research BTC markets, test entry rules, and review your trades.' },
} as const;
