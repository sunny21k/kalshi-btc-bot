import type { NbaGame, NbaMetric, NbaProfile } from '../types/sports';

export const NBA_METRICS: Array<{ id: NbaMetric; label: string; short: string }> = [
  { id: 'points', label: 'Points', short: 'PTS' }, { id: 'rebounds', label: 'Rebounds', short: 'REB' },
  { id: 'assists', label: 'Assists', short: 'AST' }, { id: 'threes', label: 'Threes', short: '3PM' },
];
export const NBA_DEMO_NOTICE = 'Example data. These are fictional profiles, not real NBA player stats, results, or live betting lines. Sportsbook closing lines are not connected.';
const EXAMPLE_DATES = ['2026-12-04', '2026-12-07', '2026-12-09', '2026-12-12', '2026-12-14', '2026-12-17', '2026-12-19', '2026-12-22', '2026-12-26', '2026-12-28'];
const EXAMPLE_OPPONENTS: NonNullable<NbaGame['opponent']>[] = ['LAL', 'MIA', 'ATL', 'CHI', 'GSW', 'ORL', 'MIL', 'DAL', 'OKC', 'BOS'];
const EXAMPLE_SCORES = [[106, 112], [118, 110], [121, 115], [109, 103], [101, 113], [127, 119], [115, 111], [110, 116], [98, 107], [120, 111]];
function games(points: number[], rebounds: number[], assists: number[], threes: number[], minutes = [31, 34, 36, 29, 33, 38, 35, 34, 27, 36]): NbaGame[] {
  return points.map((value, i) => ({ game: i + 1, location: i % 2 ? 'home' : 'away', minutes: minutes[i], points: value, rebounds: rebounds[i], assists: assists[i], threes: threes[i], playedOn: EXAMPLE_DATES[i], opponent: EXAMPLE_OPPONENTS[i], score: { team: EXAMPLE_SCORES[i][0], opponent: EXAMPLE_SCORES[i][1] }, dataSource: 'example' }));
}
export const NBA_DEMO_PROFILES: NbaProfile[] = [
  { id: 'example-guard', name: 'Example Guard', role: 'Guard', initials: 'G', lines: { points: 24.5, rebounds: 4.5, assists: 6.5, threes: 2.5 }, games: games([19,24,31,27,22,35,28,26,18,30], [4,3,6,5,2,4,5,6,3,4], [5,9,7,8,4,10,6,7,5,8], [2,3,4,2,1,5,3,2,1,4]) },
  { id: 'example-wing', name: 'Example Wing', role: 'Wing', initials: 'W', lines: { points: 21.5, rebounds: 7.5, assists: 3.5, threes: 2.5 }, games: games([14,22,18,26,19,28,24,21,16,25], [7,6,8,5,9,10,6,8,7,9], [2,3,4,3,5,4,2,3,4,5], [1,3,2,4,2,3,3,2,1,4], [30,33,35,27,31,36,34,32,25,34]) },
  { id: 'example-center', name: 'Example Center', role: 'Center', initials: 'C', lines: { points: 17.5, rebounds: 11.5, assists: 2.5, threes: .5 }, games: games([16,18,20,12,22,17,19,24,14,21], [12,10,14,9,13,16,11,14,8,15], [2,3,2,1,4,2,3,4,2,3], [0,0,1,0,0,1,0,1,0,0], [26,29,32,24,33,35,30,34,22,31]) },
];
