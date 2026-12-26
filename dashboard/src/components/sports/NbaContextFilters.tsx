import { Info } from 'lucide-react';

export type NbaContextFiltersProps = {
  b2bOnly: boolean;
  restAvailable: boolean;
  onB2bChange: (value: boolean) => void;
  minimumFga: number;
  maximumFga: number;
  fgaAvailable?: boolean;
  onFgaChange: (value: number) => void;
  filter?: 'b2b' | 'fga' | 'defense';
};

export function NbaContextFilters({ b2bOnly, restAvailable, onB2bChange, minimumFga, maximumFga, fgaAvailable = maximumFga > 0, onFgaChange, filter }: NbaContextFiltersProps) {
  const setFga = (value: number) => onFgaChange(Math.min(maximumFga, Math.max(0, Math.round(value))));
  return <section className="nba-extra-filter-controls" aria-label="Additional filter controls">
    {(!filter || filter === 'b2b') && <div className="nba-filter-row"><span title="Player appearances on consecutive calendar dates, rather than the team's full schedule.">Player B2B</span><div className="nba-filter-options" role="group" aria-label="Player back-to-back appearances"><button type="button" aria-pressed={!b2bOnly} onClick={() => onB2bChange(false)}>All</button><button type="button" aria-pressed={b2bOnly} disabled={!restAvailable} title={restAvailable ? 'Only appearances on consecutive dates' : 'Needs at least two dated appearances'} onClick={() => onB2bChange(true)}>B2B</button></div></div>}
    {(!filter || filter === 'fga') && <div className="nba-filter-row"><label htmlFor="nba-minimum-fga" title="Minimum field-goal attempts in each game">FGA min.</label><div className="nba-fga-control"><input id="nba-minimum-fga" aria-label="Minimum field-goal attempts" type="range" min="0" max={maximumFga} step="1" value={minimumFga} disabled={maximumFga <= 0} aria-valuetext={!fgaAvailable ? 'Field-goal attempts not available' : minimumFga ? `At least ${minimumFga} attempts` : 'Any number of attempts'} onChange={event => setFga(Number(event.target.value))}/><output htmlFor="nba-minimum-fga">{!fgaAvailable ? '—' : minimumFga ? `${minimumFga}+` : 'Any'}</output></div></div>}
    {(!filter || filter === 'defense') && <div className="nba-filter-row"><span>Def / pos.</span><span className="nba-context-missing" tabIndex={0} title="Opponent defense-versus-position data is not connected." aria-label="Defense versus position unavailable: opponent defensive data is not connected."><Info size={12}/>No data</span></div>}
  </section>;
}
