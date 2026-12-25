import { Info } from 'lucide-react';
import { NumberRangeSlider } from '../ui/NumberRangeSlider';
import type { NumberRange } from '../../lib/numberRange';

export type NbaContextFiltersProps = {
  b2bOnly: boolean;
  restAvailable: boolean;
  onB2bChange: (value: boolean) => void;
  fgaRange: NumberRange;
  maximumFga: number;
  fgaAvailable?: boolean;
  onFgaChange: (value: NumberRange) => void;
  filter?: 'b2b' | 'fga' | 'defense';
};

export function NbaContextFilters({ b2bOnly, restAvailable, onB2bChange, fgaRange, maximumFga, fgaAvailable = maximumFga > 0, onFgaChange, filter }: NbaContextFiltersProps) {
  return <section className="nba-extra-filter-controls" aria-label="Additional filter controls">
    {(!filter || filter === 'b2b') && <div className="nba-filter-row"><span title="Player appearances on consecutive calendar dates, rather than the team's full schedule.">Player B2B</span><div className="nba-filter-options" role="group" aria-label="Player back-to-back appearances"><button type="button" aria-pressed={!b2bOnly} onClick={() => onB2bChange(false)}>All</button><button type="button" aria-pressed={b2bOnly} disabled={!restAvailable} title={restAvailable ? 'Only appearances on consecutive dates' : 'Needs at least two dated appearances'} onClick={() => onB2bChange(true)}>B2B</button></div></div>}
    {(!filter || filter === 'fga') && <NumberRangeSlider value={fgaRange} maximum={maximumFga} onChange={onFgaChange} label="Field-goal attempts" unit="FGA" ariaUnit="attempts" available={fgaAvailable}/>}
    {(!filter || filter === 'defense') && <div className="nba-filter-row"><span>Def / pos.</span><span className="nba-context-missing" tabIndex={0} title="Opponent defense-versus-position data is not connected." aria-label="Defense versus position unavailable: opponent defensive data is not connected."><Info size={12}/>No data</span></div>}
  </section>;
}
