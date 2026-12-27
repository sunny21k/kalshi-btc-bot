import { gameOpponent } from '../../lib/nbaGameDetails';
import type { NbaGame } from '../../types/sports';
import { nbaTeamStyle } from '../../content/nbaTeamColors';

export function NbaOpponent({ game, fullName = false }: { game: NbaGame; fullName?: boolean }) {
  const team = gameOpponent(game);
  return <span className="nba-opponent nba-team-accent" style={nbaTeamStyle(team?.code)}>
    {team?.logo && <img src={team.logo} alt="" width="22" height="22" decoding="async"/>}
    <span>{game.location === 'away' ? '@' : 'vs'} {team ? (fullName ? team.name : team.code) : 'Opponent not recorded'}</span>
  </span>;
}
