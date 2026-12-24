import type { NbaTeamCode } from '../types/sports';

// Logos are cached from the NBA's team directory; game fixtures remain fictional.
export const NBA_TEAMS: Record<NbaTeamCode, { name: string; logo: string }> = {
  ATL: { name: 'Atlanta Hawks', logo: '/teams/nba/ATL.svg' },
  BOS: { name: 'Boston Celtics', logo: '/teams/nba/BOS.svg' },
  CHI: { name: 'Chicago Bulls', logo: '/teams/nba/CHI.svg' },
  DAL: { name: 'Dallas Mavericks', logo: '/teams/nba/DAL.svg' },
  GSW: { name: 'Golden State Warriors', logo: '/teams/nba/GSW.svg' },
  LAL: { name: 'Los Angeles Lakers', logo: '/teams/nba/LAL.svg' },
  MIA: { name: 'Miami Heat', logo: '/teams/nba/MIA.svg' },
  MIL: { name: 'Milwaukee Bucks', logo: '/teams/nba/MIL.svg' },
  OKC: { name: 'Oklahoma City Thunder', logo: '/teams/nba/OKC.svg' },
  ORL: { name: 'Orlando Magic', logo: '/teams/nba/ORL.svg' },
};
