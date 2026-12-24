import { NBA_TEAMS } from '../../content/nbaTeams';
import type { NbaGame } from '../../types/sports';

export function NbaOpponent({ game, fullName = false }: { game: NbaGame; fullName?: boolean }) {
  const team = game.opponent ? NBA_TEAMS[game.opponent] : null;
  return <span className="nba-opponent">
    {team && <img src={team.logo} alt="" width="22" height="22" decoding="async"/>}
    <span>{game.location === 'away' ? '@' : 'vs'} {team ? (fullName ? team.name : game.opponent) : 'Opponent not recorded'}</span>
  </span>;
}
