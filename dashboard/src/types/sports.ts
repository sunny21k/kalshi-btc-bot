export type NbaMetric = 'points' | 'rebounds' | 'assists' | 'threes';
export type ResearchSide = 'over' | 'under';
export type MinutesRange = [number, number];
export type NbaGame = { game: number; location: 'home' | 'away'; minutes: number; points: number; rebounds: number; assists: number; threes: number };
export type NbaProfile = { id: string; name: string; role: string; initials: string; lines: Record<NbaMetric, number>; games: NbaGame[] };
