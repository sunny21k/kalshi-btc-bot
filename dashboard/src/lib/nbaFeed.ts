import type { NbaGame, NbaMatchup, NbaProfile, NbaRoster, NbaRosterPlayer, NbaSelection, NbaTeam } from '../types/sports';

const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const array = (value: unknown): unknown[] => Array.isArray(value) ? value : [];
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const id = (value: unknown) => /^\d+$/.test(String(value)) ? String(value) : '';
const numeric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : typeof value === 'string' && /^\d+(\.\d+)?$/.test(value) ? Number(value) : null;

export function nbaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
export function validNbaDate(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
}
export function shiftNbaDate(date: string, days: number) {
  if (!validNbaDate(date)) throw Error('Choose a valid date.');
  const parsed = new Date(`${date}T12:00:00Z`);
  parsed.setUTCDate(parsed.getUTCDate() + days);
  return parsed.toISOString().slice(0, 10);
}
export function nbaTipoff(matchup: NbaMatchup) {
  if (matchup.state !== 'pre') return matchup.status;
  return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }).format(new Date(matchup.startsAt)) + ' ET';
}
export function nbaLogo(value: unknown) {
  try { const url = new URL(text(value)); return url.protocol === 'https:' && url.hostname === 'a.espncdn.com' ? url.href : null; } catch { return null; }
}
export function nbaHeadshot(value: unknown) {
  try {
    const url = new URL(text(value));
    return url.origin === 'https://a.espncdn.com' && !url.username && !url.password && /^\/i\/headshots\/nba\/players\/(?:[a-z]+\/)?\d+\.(?:png|jpe?g|webp)$/i.test(url.pathname) ? url.href : null;
  } catch { return null; }
}
export function nbaMatchupMatches(game: NbaMatchup, rosters: Record<string, NbaRoster>, value: string) {
  const query = value.trim().toLowerCase();
  return !query || [game.away, game.home].some(team => {
    const roster = rosters[`${game.season}:${team.id}`];
    return `${team.name} ${team.code}`.toLowerCase().includes(query) || roster?.state !== 'ready' || roster.players.some(player => `${player.name} ${player.shortName}`.toLowerCase().includes(query));
  });
}
function team(value: unknown): NbaTeam | null {
  const row = record(value);
  const teamId = id(row.id), name = text(row.displayName), code = text(row.abbreviation);
  return teamId && name && code ? { id: teamId, name, code, logo: nbaLogo(row.logo) } : null;
}

export function parseNbaSlate(payload: unknown, date: string): NbaMatchup[] {
  const data = record(payload);
  if (!Array.isArray(data.events)) throw Error('The NBA schedule response was incomplete. Try again.');
  const games: NbaMatchup[] = [];
  const seen = new Set<string>();
  for (const value of data.events) {
    const event = record(value), competition = record(array(event.competitions)[0]);
    const competitors = array(competition.competitors).map(record);
    const away = team(competitors.find(item => item.homeAway === 'away')?.team);
    const home = team(competitors.find(item => item.homeAway === 'home')?.team);
    const eventId = id(event.id), startsAt = text(event.date), timestamp = Date.parse(startsAt);
    if (!eventId || seen.has(eventId) || !home || !away || !Number.isFinite(timestamp) || nbaDate(new Date(timestamp)) !== date) continue;
    const status = record(record(event.status).type), season = record(event.season);
    const year = numeric(season.year);
    if (!year) continue;
    seen.add(eventId);
    games.push({ id: eventId, startsAt, date, season: year, seasonType: numeric(season.type) ?? 2, home, away, state: text(status.state), status: text(status.shortDetail) || text(status.description) || 'Status unavailable' });
  }
  if (data.events.length && !games.length) throw Error('The feed did not return a usable schedule for this date. Try again.');
  return games.sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function parseNbaRoster(payload: unknown, teamId: string, season: number): NbaRosterPlayer[] {
  const data = record(payload);
  if (!Array.isArray(data.athletes) || String(record(data.team).id) !== teamId || numeric(record(data.season).year) !== season) throw Error('This team roster is not available for the selected season.');
  const seen = new Set<string>(), players: NbaRosterPlayer[] = [];
  for (const value of data.athletes) {
    const athlete = record(value), playerId = id(athlete.id), name = text(athlete.displayName);
    if (!playerId || !name || seen.has(playerId)) continue;
    seen.add(playerId);
    const injury = array(athlete.injuries).map(record).map(row => text(row.status)).find(Boolean);
    const rosterStatus = record(athlete.status);
    players.push({ id: playerId, name, shortName: text(athlete.shortName) || name, role: text(record(athlete.position).abbreviation), jersey: text(athlete.jersey), status: injury || (rosterStatus.type === 'active' ? '' : text(rosterStatus.name)), teamId, headshot: nbaHeadshot(record(athlete.headshot).href) });
  }
  if (data.athletes.length && !players.length) throw Error('The team roster response was incomplete. Try again.');
  return players.sort((a, b) => a.name.localeCompare(b.name));
}

export function rosterProfile(selection: NbaSelection): NbaProfile {
  const { player } = selection;
  const team = [selection.matchup.away, selection.matchup.home].find(team => team.id === player.teamId) ?? null;
  return { id: `espn-${player.id}`, name: player.name, initials: '', role: player.role, headshot: nbaHeadshot(player.headshot), team, lines: { points: null, rebounds: null, assists: null, threes: null }, games: [], dataSource: 'recorded' };
}

export function availableNbaSeasons(payload: unknown, latest: number) {
  const filter = array(record(payload).filters).map(record).find(row => row.name === 'season');
  return [...new Set(array(filter?.options).map(record).map(row => numeric(row.value)).filter((year): year is number => year !== null && Number.isInteger(year) && year >= 1947 && year <= latest))].sort((a, b) => b - a);
}

export function parseNbaHistory(payload: unknown, selection: NbaSelection, season = selection.matchup.season): NbaGame[] {
  const data = record(payload), names = array(data.names).map(text), events = record(data.events);
  if (!Array.isArray(data.seasonTypes) || !names.length) throw Error('Player game history is not available.');
  const reported = array(data.filters).map(record).find(filter => filter.name === 'season');
  if (reported && numeric(reported.value) !== season) throw Error('The feed returned a different season. Try again.');
  const label = `${season - 1}-${String(season).slice(-2)}`;
  const seasonTypes = array(data.seasonTypes).map(record);
  if (seasonTypes.length && !seasonTypes.some(row => text(row.displayName).includes(label))) throw Error('The feed returned a different season. Try again.');
  const seasonName = selection.matchup.seasonType === 1 ? /preseason/i : /regular season|postseason|playoffs/i;
  const rows = seasonTypes.filter(row => text(row.displayName).includes(label) && seasonName.test(text(row.displayName))).flatMap(row => array(row.categories).map(record).flatMap(category => array(category.events)));
  const seen = new Set<string>();
  const games: Array<NbaGame & { at: number }> = [];
  for (const value of rows) {
    const row = record(value), eventId = id(row.eventId), event = record(events[eventId]);
    const at = Date.parse(text(event.gameDate));
    if (!eventId || seen.has(eventId) || !Number.isFinite(at) || at >= Date.parse(selection.matchup.startsAt)) continue;
    const stats = array(row.stats);
    const stat = (key: string) => numeric(stats[names.indexOf(key)]);
    const minutesValue = stats[names.indexOf('minutes')];
    const minutes = typeof minutesValue === 'string' && /^\d+:\d{2}$/.test(minutesValue) ? Number(minutesValue.split(':')[0]) + Number(minutesValue.split(':')[1]) / 60 : numeric(minutesValue);
    const points = stat('points'), rebounds = stat('totalRebounds'), assists = stat('assists');
    const shooting = text(stats[names.indexOf('threePointFieldGoalsMade-threePointFieldGoalsAttempted')]);
    const threes = /^\d+-\d+$/.test(shooting) ? Number(shooting.split('-')[0]) : stat('threePointFieldGoalsMade');
    const fieldGoals = text(stats[names.indexOf('fieldGoalsMade-fieldGoalsAttempted')]);
    const [made, attempted] = /^\d+-\d+$/.test(fieldGoals) ? fieldGoals.split('-').map(Number) : [null, null];
    const attempts = attempted !== null && made !== null && made <= attempted ? attempted : stat('fieldGoalAttempts');
    const fieldGoalAttempts = attempts !== null && Number.isInteger(attempts) && attempts >= 0 ? attempts : null;
    if ([minutes, points, rebounds, assists, threes].some(value => value === null || value < 0)) continue;
    const home = event.atVs === 'vs';
    const ownScore = numeric(home ? event.homeTeamScore : event.awayTeamScore), opponentScore = numeric(home ? event.awayTeamScore : event.homeTeamScore);
    const opponent = record(event.opponent);
    seen.add(eventId);
    games.push({ game: 0, eventId, at, season, playedOn: nbaDate(new Date(at)), location: home ? 'home' : 'away', minutes: Number(minutes!.toFixed(2)), points: points!, rebounds: rebounds!, assists: assists!, threes: threes!, fieldGoalAttempts, score: ownScore !== null && opponentScore !== null ? { team: ownScore, opponent: opponentScore } : null, opponentId: id(opponent.id), opponentName: text(opponent.displayName), opponentCode: text(opponent.abbreviation), opponentLogo: nbaLogo(opponent.logo), dataSource: 'recorded' });
  }
  return games.sort((a, b) => a.at - b.at).map(({ at: _at, ...game }, index) => ({ ...game, game: index + 1 }));
}
