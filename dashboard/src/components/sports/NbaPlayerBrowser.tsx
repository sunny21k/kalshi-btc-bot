import React from 'react';
import { Search, Users } from 'lucide-react';
import { NBA_METRICS } from '../../content/nbaDemo';
import type { NbaMetric, NbaProfile } from '../../types/sports';

type Props = {
  profiles: NbaProfile[];
  selected: NbaProfile;
  metric: NbaMetric;
  onSelect: (profile: NbaProfile) => void;
};

export function NbaPlayerBrowser({ profiles, selected, metric, onSelect }: Props) {
  const [query, setQuery] = React.useState('');
  const [role, setRole] = React.useState('all');
  const matches = profiles.filter(profile =>
    (role === 'all' || profile.role === role) &&
    `${profile.name} ${profile.role}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const stat = NBA_METRICS.find(item => item.id === metric)!;

  return (
    <aside className="nba-browser nba-desk-panel" aria-label="Example player profiles">
      <header className="nba-panel-heading"><span><Users size={15}/>Players</span><small>{matches.length} examples</small></header>
      <div className="nba-browser-controls">
        <label className="nba-profile-search"><Search size={15}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search players" aria-label="Search example player profiles"/></label>
        <label className="nba-role-filter"><span>Position</span><select value={role} onChange={event => setRole(event.target.value)}><option value="all">All positions</option>{['Guard', 'Wing', 'Center'].map(value => <option key={value}>{value}</option>)}</select></label>
      </div>
      <div className="nba-browser-list">
        {matches.map(profile => (
          <button type="button" key={profile.id} className="nba-profile-button" aria-pressed={selected.id === profile.id} onClick={() => onSelect(profile)}>
            <span className="nba-avatar">{profile.initials}</span>
            <span className="nba-profile-copy"><strong>{profile.name}</strong><small>{profile.role} · fictional</small><span className="nba-profile-line">{profile.lines[metric].toFixed(1)} <small>{stat.short}</small></span></span>
          </button>
        ))}
        {!matches.length && <p className="nba-empty-search">No examples match. Try another name or position.</p>}
      </div>
      <footer>Example profiles only.<br/>Live NBA players and odds are not connected.</footer>
    </aside>
  );
}
