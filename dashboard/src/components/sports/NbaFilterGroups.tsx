import { useId, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { formatMinutes } from '../../lib/minutesRange';
import type { MinutesRange, NbaTeam } from '../../types/sports';
import { MinutesRangeSlider } from '../ui/MinutesRangeSlider';
import { NbaContextFilters, type NbaContextFiltersProps } from './NbaContextFilters';

const GROUPS = [{ id: 'all', label: 'All filters' }, { id: 'matchup', label: 'Matchups' }, { id: 'workload', label: 'Workload' }, { id: 'shooting', label: 'Shots' }] as const;
type Group = typeof GROUPS[number]['id'];
type Filter = 'minutes' | 'b2b' | 'fga' | 'h2h' | 'defense';
type Props = {
  minutes: MinutesRange; maximumMinutes: number; onMinutesChange: (value: MinutesRange) => void;
  h2h: boolean; opponent: NbaTeam | null; onH2hChange: (value: boolean) => void;
  context?: NbaContextFiltersProps;
};
type PanelProps = Props & { id: string; group: Group; query: string; open: Filter | null; onGroup: (value: Group) => void; onQuery: (value: string) => void; onOpen: (value: Filter | null) => void };

export function NbaFilterGroupsPanel(props: PanelProps) {
  const { id, group, query, open, context } = props;
  const minutesActive = props.minutes[0] > 0 || props.minutes[1] < props.maximumMinutes;
  const fgaActive = !!context && (context.fgaRange[0] > 0 || context.fgaRange[1] < context.maximumFga);
  const filters: Array<{ id: Filter; group: Group; label: string; value: string; active: boolean; search: string; disabled?: boolean }> = [
    { id: 'minutes', group: 'workload', label: 'Minutes', value: minutesActive ? `${formatMinutes(props.minutes[0])}–${formatMinutes(props.minutes[1])}` : 'Any', active: minutesActive, search: 'minutes playing time' },
    { id: 'b2b', group: 'workload', label: 'Player B2B', value: context?.b2bOnly ? 'On' : 'Any', active: !!context?.b2bOnly, search: 'b2b back to back rest appearances', disabled: !context },
    { id: 'h2h', group: 'matchup', label: 'Head to head', value: props.h2h ? props.opponent?.code ?? 'On' : 'Any', active: props.h2h, search: 'h2h head to head opponent matchup' },
    { id: 'fga', group: 'shooting', label: 'FGA', value: !context || context.fgaAvailable === false ? 'No data' : fgaActive ? `${context.fgaRange[0]}–${context.fgaRange[1]}` : 'Any', active: fgaActive, search: 'fga field goal attempts shooting', disabled: !context },
    { id: 'defense', group: 'matchup', label: 'Defense / position', value: 'No data', active: false, search: 'def defense versus vs position opponent ranking', disabled: true },
  ];
  const visible = filters.filter(filter => (group === 'all' || filter.group === group) && filter.search.includes(query.trim().toLowerCase()));
  const selected = visible.find(filter => filter.id === open && !filter.disabled);
  return <section className="nba-filter-browser" aria-label="More research filters">
    <label className="nba-filter-search"><Search size={13}/><input type="search" aria-label="Find a research filter" placeholder="Find a filter" value={query} onChange={event => props.onQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') props.onQuery(''); }}/></label>
    <div className="nba-filter-group-tabs" role="tablist" aria-label="Filter groups">{GROUPS.map((item, index) => <button key={item.id} id={`${id}-tab-${item.id}`} type="button" role="tab" aria-selected={group === item.id} aria-controls={`${id}-panel`} tabIndex={group === item.id ? 0 : -1} onClick={() => props.onGroup(item.id)} onKeyDown={event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? GROUPS.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + GROUPS.length) % GROUPS.length;
      props.onGroup(GROUPS[next].id);
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus();
    }}>{item.label}</button>)}</div>
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${group}`} className="nba-filter-group-panel">
      <div className="nba-filter-tiles">{visible.map(filter => <button key={filter.id} className="nba-filter-tile" type="button" data-active={filter.active} aria-label={`${filter.label}${filter.id === 'minutes' ? ' range' : ''} filter: ${filter.value}`} aria-expanded={filter.disabled ? undefined : open === filter.id} aria-controls={filter.disabled ? undefined : `${id}-controls-${filter.id}`} disabled={filter.disabled} title={filter.id === 'defense' ? 'Opponent defense-versus-position data is not connected.' : undefined} onClick={() => props.onOpen(open === filter.id ? null : filter.id)}><span>{filter.label}</span><small>{filter.value}{!filter.disabled && <ChevronDown size={11}/>}</small></button>)}</div>
      {!visible.length && <p className="nba-filter-no-match">No filters match. Try another search.</p>}
      {filters.filter(filter => !filter.disabled).map(filter => <div key={filter.id} id={`${id}-controls-${filter.id}`} className="nba-filter-expanded" role="region" aria-label={`${filter.label} controls`} hidden={selected?.id !== filter.id}>
        {selected?.id === filter.id && <>
          {filter.id === 'minutes' && <MinutesRangeSlider value={props.minutes} maximum={props.maximumMinutes} onChange={props.onMinutesChange}/>}
          {filter.id === 'h2h' && <div className="nba-filter-options" role="group" aria-label="Opponent matchup"><button type="button" aria-pressed={!props.h2h} onClick={() => props.onH2hChange(false)}>All teams</button><button type="button" aria-pressed={props.h2h} disabled={!props.opponent} title={props.opponent ? `Head to head against ${props.opponent.name}` : 'Choose a player from a scheduled game'} onClick={() => props.onH2hChange(true)}>H2H{props.opponent ? ` · ${props.opponent.code}` : ''}</button></div>}
          {(filter.id === 'b2b' || filter.id === 'fga') && context && <NbaContextFilters {...context} filter={filter.id}/>}
        </>}
      </div>)}
    </div>
  </section>;
}
export function NbaFilterGroups(props: Props) {
  const id = useId();
  const [group, setGroup] = useState<Group>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Filter | null>(null);
  return <NbaFilterGroupsPanel {...props} id={id} group={group} query={query} open={open} onGroup={value => { setGroup(value); setQuery(''); setOpen(null); }} onQuery={value => { setQuery(value); setGroup('all'); setOpen(null); }} onOpen={setOpen}/>;
}
