export type BrandKey = 'hub' | 'sports' | 'trading';

export const BRANDS = {
  hub: { name: 'Crossline', href: '/', label: 'Sports & market research', icon: '/brands/crossline.svg', description: 'A shared home for sports research and BTC trading tools.' },
  sports: { name: 'Courtline', href: '/sports', label: 'Sports research', icon: '/brands/courtline.svg', description: 'Sports research, starting with NBA player logs and prop-line comparisons.' },
  trading: { name: 'Tickline', href: '/trading', label: 'Market research & trading', icon: '/brands/tickline.svg', description: 'Research BTC markets, test entry rules, and review your trades.' },
} as const;
