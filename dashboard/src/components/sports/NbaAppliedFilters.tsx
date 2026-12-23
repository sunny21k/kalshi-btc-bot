import { X } from 'lucide-react';
import type { AppliedFilterId, AppliedNbaFilter } from '../../lib/nbaAppliedFilters';

export function NbaAppliedFilters({ filters, onRemove }: { filters: AppliedNbaFilter[]; onRemove: (id: AppliedFilterId) => void }) {
  return <div className="nba-applied-filters" role="group" aria-label="Applied chart filters">
    <span className="nba-applied-label">Applied</span>
    {filters.length ? filters.map(filter => <button key={filter.id} type="button" aria-label={`Remove ${filter.label} filter`} onClick={() => onRemove(filter.id)}><span>{filter.label}</span><X size={11}/></button>) : <span className="nba-applied-empty">No additional filters</span>}
  </div>;
}
