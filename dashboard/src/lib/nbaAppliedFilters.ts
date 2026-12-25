import { formatMinutes } from './minutesRange';
import { lookbackLabel, researchSeasonLabel } from './nbaFilters';
import type { MinutesRange, ResearchSeason, ResearchWindow } from '../types/sports';

export type AppliedFilterId = 'season' | 'games' | 'line' | 'location' | 'h2h' | 'minutes' | 'b2b' | 'fga';
export type AppliedNbaFilter = { id: AppliedFilterId; label: string };
type Selection = {
  season: ResearchSeason; currentSeason: number; window: ResearchWindow;
  line: number | null; side: 'over' | 'under'; metric: string; location: string;
  h2h: boolean; opponentCode?: string; minutes: MinutesRange; maximumMinutes: number;
  b2bOnly: boolean; fgaRange: [number, number]; maximumFga: number;
};

export function appliedNbaFilters(value: Selection): AppliedNbaFilter[] {
  const filters: AppliedNbaFilter[] = [];
  if (value.season !== 'all') filters.push({ id: 'season', label: researchSeasonLabel(value.currentSeason, value.season) });
  if (value.window !== 'max') filters.push({ id: 'games', label: lookbackLabel(value.window) });
  if (value.line !== null) filters.push({ id: 'line', label: `${value.side === 'over' ? 'Over' : 'Under'} ${value.line} ${value.metric}` });
  if (value.location !== 'all') filters.push({ id: 'location', label: value.location === 'home' ? 'Home games' : 'Away games' });
  if (value.h2h) filters.push({ id: 'h2h', label: `H2H${value.opponentCode ? ` · ${value.opponentCode}` : ''}` });
  if (value.minutes[0] > 0 || value.minutes[1] < value.maximumMinutes) filters.push({ id: 'minutes', label: `${formatMinutes(value.minutes[0])}–${formatMinutes(value.minutes[1])} min` });
  if (value.b2bOnly) filters.push({ id: 'b2b', label: 'Player B2B' });
  if (value.fgaRange[0] > 0 || value.fgaRange[1] < value.maximumFga) filters.push({ id: 'fga', label: `FGA ${value.fgaRange[0]}–${value.fgaRange[1]}` });
  return filters;
}
