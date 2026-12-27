import { useState } from 'react';
import type { NbaTeam } from '../../types/sports';

export function NbaTeamLogo({ team }: { team: NbaTeam }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return <span className="nba-player-team-logo" title={team.name}>
    {team.logo && team.logo !== failedSource ? <img src={team.logo} alt={`${team.name} logo`} width="24" height="24" decoding="async" onError={() => setFailedSource(team.logo)}/> : <abbr title={team.name}>{team.code}</abbr>}
  </span>;
}
