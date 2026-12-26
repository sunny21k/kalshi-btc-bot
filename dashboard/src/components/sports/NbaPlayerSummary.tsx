import { NBA_METRICS } from '../../content/nbaDemo';
import { researchSummary } from '../../lib/nbaResearch';
import type { NbaGame, NbaMetric, NbaProfile } from '../../types/sports';
import { NbaPlayerAvatar } from './NbaPlayerAvatar';
import { nbaTeamStyle } from '../../content/nbaTeamColors';
import { NbaTeamLogo } from './NbaTeamLogo';

type Props = { profile: NbaProfile; metric: NbaMetric; games: NbaGame[]; line: number | null; side: 'over' | 'under' };

export function NbaPlayerSummary({ profile, metric, games, line, side }: Props) {
  const summary = researchSummary(games, metric, line);
  const matching = side === 'over' ? summary.above : summary.below;
  const rate = matching !== null && summary.count ? matching / summary.count * 100 : null;
  const stat = NBA_METRICS.find(item => item.id === metric)!;

  return (
    <header className="nba-player-summary">
      <div className="nba-player-identity nba-team-accent" style={nbaTeamStyle(profile.team?.code)} data-team={profile.team?.code}>
        <NbaPlayerAvatar src={profile.headshot} size={56} loading="eager"/>
        <div className="nba-player-copy"><span className="nba-profile-kicker">{profile.dataSource === 'recorded' ? 'PLAYER GAME LOG' : 'FICTIONAL PROFILE'}</span><h2>{profile.name}</h2>
          <div className="nba-player-meta">{profile.role && <span>{profile.role}</span>}{profile.team && <span className="nba-player-team"><NbaTeamLogo team={profile.team} size={18}/><span>{profile.team.name}</span></span>}</div>
          <p>{line === null ? 'Set a comparison line' : `${side === 'over' ? 'Over' : 'Under'} ${String(line)} ${stat.short}`}<span>Comparison line</span></p>
        </div>
      </div>
      <div className={`nba-comparison-rate nba-comparison-${side}`} data-empty={rate === null}><span>Games {side} line</span><strong>{rate === null ? '—' : `${rate.toFixed(0)}%`}</strong><small>{matching === null || !summary.count ? 'No comparison' : `${matching} / ${summary.count} games`}</small></div>
      <dl className="nba-player-averages" aria-label="Averages for filtered games">
        {NBA_METRICS.map(item => <div key={item.id} data-active={metric === item.id}><dt>{item.short}</dt><dd>{researchSummary(games, item.id, null).average?.toFixed(1) ?? '—'}</dd></div>)}
        <div><dt>MIN</dt><dd>{summary.averageMinutes?.toFixed(1) ?? '—'}</dd></div>
      </dl>
    </header>
  );
}
