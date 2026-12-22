export type NbaMetric = 'points' | 'rebounds' | 'assists' | 'threes';
export type ResearchSide = 'over' | 'under';
export type MinutesRange = [number, number];
export type NbaTeamCode = 'ATL' | 'BOS' | 'CHI' | 'DAL' | 'GSW' | 'LAL' | 'MIA' | 'MIL' | 'OKC' | 'ORL';
export type SportsbookClosingLine = {
  book: string;
  line: number;
  overOdds?: number | null;
  underOdds?: number | null;
  source: 'recorded' | 'example';
};
export type NbaGame = {
  game: number;
  location: 'home' | 'away';
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  threes: number;
  playedOn?: string | null;
  opponent?: NbaTeamCode | null;
  score?: { team: number; opponent: number } | null;
  closingLines?: Partial<Record<NbaMetric, SportsbookClosingLine[]>>;
  dataSource?: 'example' | 'recorded';
};
export type NbaProfile = { id: string; name: string; role: string; initials: string; lines: Record<NbaMetric, number>; games: NbaGame[] };
