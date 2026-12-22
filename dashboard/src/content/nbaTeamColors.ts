import type { CSSProperties } from 'react';

export const NBA_TEAM_COLORS = {
  ATL: '#E34B59', BOS: '#269C6B', BKN: '#939BA6', CHA: '#299DA4',
  CHI: '#D94357', CLE: '#A63D5C', DAL: '#398DCD', DEN: '#D4AD4A',
  DET: '#D9344D', GSW: '#E4B73E', HOU: '#DD4258', IND: '#DEB844',
  LAC: '#D74D62', LAL: '#A477CA', MEM: '#7D9AC9', MIA: '#D44961',
  MIL: '#51966B', MIN: '#6292B0', NOP: '#929BA7', NYK: '#EE8437',
  OKC: '#3D99D2', ORL: '#438DD3', PHI: '#4B86CF', PHX: '#DE8440',
  POR: '#D84C5B', SAC: '#9273BE', SAS: '#9AA3AE', TOR: '#D24C60',
  UTA: '#9582D0', WAS: '#658CB1',
} as const;

const ALIASES: Record<string, keyof typeof NBA_TEAM_COLORS> = { GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA', WSH: 'WAS', PHO: 'PHX' };
export function nbaTeamColor(code?: string | null) {
  const key = code?.trim().toUpperCase() ?? '';
  return NBA_TEAM_COLORS[ALIASES[key] ?? key as keyof typeof NBA_TEAM_COLORS] ?? '#939BA6';
}
export function nbaTeamStyle(code?: string | null): CSSProperties {
  return { '--nba-team-color': nbaTeamColor(code) } as CSSProperties;
}
