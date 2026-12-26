import React from 'react';
import { Search } from 'lucide-react';
import { NBA_METRICS } from '../../content/nbaDemo';
import { parseResearchLine } from '../../lib/nbaResearch';
import type { NbaMetric, NbaProfile } from '../../types/sports';
import { LineScrubber } from '../ui/LineScrubber';
import { SelectMenu } from '../ui/SelectMenu';
import { SubjectImage } from '../ui/SubjectImage';

const POSITIONS = [{ value: 'all', label: 'All positions' }, ...['Guard', 'Wing', 'Center'].map(value => ({ value, label: value }))];
type Props = {
  profiles: NbaProfile[];
  selected: NbaProfile;
  metric: NbaMetric;
  onSelect: (profile: NbaProfile) => void;
  getLine: (profile: NbaProfile) => string;
  onLineChange: (profile: NbaProfile, value: number) => void;
};

export function NbaPlayerBrowser({ profiles, selected, metric, onSelect, getLine, onLineChange }: Props) {
  const [query, setQuery] = React.useState('');
  const [role, setRole] = React.useState('all');
  const matches = profiles.filter(profile =>
    (role === 'all' || profile.role === role) &&
    `${profile.name} ${profile.role}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const stat = NBA_METRICS.find(item => item.id === metric)!;

  return (
    <aside className="nba-browser nba-desk-panel" aria-label="Example player profiles">
      <header className="nba-panel-heading"><span><SubjectImage subject="players" size={17}/>Players</span><small>{matches.length} examples</small></header>
      <div className="nba-browser-controls">
        <label className="nba-profile-search"><Search size={14}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search players" aria-label="Search example player profiles"/></label>
        <div className="nba-role-filter"><span>Position</span><SelectMenu label="Position" value={role} options={POSITIONS} onChange={setRole}/></div>
      </div>
      <div className="nba-browser-list">
        {matches.map(profile => (
          <article className="nba-profile-card" key={profile.id} data-selected={selected.id === profile.id}>
            <button type="button" className="nba-profile-button" aria-pressed={selected.id === profile.id} onClick={() => onSelect(profile)}><span className="nba-avatar">{profile.initials}</span><span className="nba-profile-copy"><strong>{profile.name}</strong><small>{profile.role} · fictional</small></span></button>
            <div className="nba-profile-card-line"><span>Example line</span><LineScrubber value={parseResearchLine(getLine(profile))} label={`${profile.name} ${stat.label.toLowerCase()} line`} unit={stat.short} compact onStart={() => onSelect(profile)} onChange={value => onLineChange(profile, value)}/></div>
          </article>
        ))}
        {!matches.length && <p className="nba-empty-search">No examples match. Try another name or position.</p>}
      </div>
      <footer>Drag a line up or down.<br/>Example profiles · NBA feed not connected.</footer>
    </aside>
  );
}
