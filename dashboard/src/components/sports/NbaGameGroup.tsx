import { ChevronDown } from 'lucide-react';
import { nbaMatchupMatches, nbaTipoff } from '../../lib/nbaFeed';
import type { NbaMatchup, NbaRoster, NbaSelection } from '../../types/sports';
import { NbaPlayerAvatar } from './NbaPlayerAvatar';
import { nbaTeamStyle } from '../../content/nbaTeamColors';

type Props = { game: NbaMatchup; rosters: Record<string, NbaRoster>; query: string; open: boolean; selected: string; onToggle: () => void; onSelect: (value: NbaSelection) => void; onRetry: () => void };
export function NbaGameGroup({ game, rosters, query, open, selected, onToggle, onSelect, onRetry }: Props) {
  const search = query.trim().toLowerCase();
  const teamMatch = [game.away, game.home].some(team => `${team.name} ${team.code}`.toLowerCase().includes(search));
  if (!nbaMatchupMatches(game, rosters, query)) return null;
  const expanded = open || !!search;
  return <section className="nba-matchup-group">
    <button className="nba-matchup-toggle" type="button" aria-expanded={expanded} aria-controls={`matchup-${game.id}`} onClick={onToggle}>
      <span className="nba-matchup-teams">{[game.away, game.home].map((team, index) => <span key={team.id} className="nba-team-accent" style={nbaTeamStyle(team.code)}>{index === 1 && <small>@</small>}{team.logo && <img src={team.logo} alt="" width="24" height="24" loading="lazy"/>}<strong>{team.code}</strong></span>)}</span>
      <span className="nba-matchup-time">{nbaTipoff(game)}<ChevronDown size={15}/></span>
    </button>
    <div id={`matchup-${game.id}`} hidden={!expanded}>
      {[game.away, game.home].map(team => {
        const roster = rosters[`${game.season}:${team.id}`];
        const players = roster?.players.filter(player => !search || teamMatch || `${player.name} ${player.shortName}`.toLowerCase().includes(search)) ?? [];
        return <section key={team.id} className="nba-team-roster nba-team-accent" style={nbaTeamStyle(team.code)} aria-label={`${team.name} roster`}><header><span>{team.code} roster</span><span>{roster?.state === 'ready' ? players.length : '—'}</span></header>
          {(!roster || roster.state === 'loading') && <div className="nba-roster-loading" role="status" aria-label={`Loading ${team.name} players`}>{[1, 2, 3].map(value => <span key={value} className="skeleton"/>)}</div>}
          {roster?.state === 'error' && <p className="nba-roster-error">{roster.error}<button type="button" onClick={onRetry}>Try again</button></p>}
          {roster?.state === 'ready' && !players.length && <p className="nba-empty-search">{search ? 'No matching players.' : 'No roster published.'}</p>}
          {players.map(player => <button key={player.id} type="button" className="nba-roster-player" aria-pressed={selected === `espn-${player.id}`} title={player.name} onClick={() => onSelect({ player, matchup: game })}><NbaPlayerAvatar src={player.headshot} size={36}/><span className="nba-roster-player-copy"><strong>{player.name}</strong><small>{player.jersey ? `#${player.jersey} · ` : ''}{player.role}{player.status ? ` · ${player.status}` : ''}</small></span></button>)}
        </section>;
      })}
    </div>
  </section>;
}
