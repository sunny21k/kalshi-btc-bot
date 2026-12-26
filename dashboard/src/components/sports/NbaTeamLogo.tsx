import { useState } from 'react';
import type { NbaTeam } from '../../types/sports';

export function NbaTeamLogo({ team, size = 24 }: { team: NbaTeam; size?: number }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  return <span className="nba-player-team-logo" title={team.name} style={{ width: size, height: size }}>
    {team.logo && team.logo !== failedSource ? <img src={team.logo} alt={`${team.name} logo`} width={size} height={size} decoding="async" onError={() => setFailedSource(team.logo)}/> : <abbr title={team.name} style={{ fontSize: size < 22 ? 7 : 9 }}>{team.code}</abbr>}
  </span>;
}
