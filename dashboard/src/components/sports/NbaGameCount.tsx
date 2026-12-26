import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { MAX_GAME_COUNT, parseGameCount } from '../../lib/nbaFilters';
import type { ResearchWindow } from '../../types/sports';

type Props = { value: ResearchWindow; available: number; onChange: (value: ResearchWindow) => void };
type StepperProps = Props & { draft: string | null; onDraft: (value: string | null) => void };

export function NbaGameCountStepper({ value, available, onChange, draft, onDraft }: StepperProps) {
  const base = value === 'max' ? Math.max(0, Math.min(MAX_GAME_COUNT, available)) : value;
  const count = Math.max(1, base);
  const invalid = draft !== null && parseGameCount(draft) === null;
  const step = (offset: number) => { onDraft(null); onChange(Math.min(MAX_GAME_COUNT, Math.max(1, base + offset))); };
  return <div className="nba-game-count" data-active={value !== 'max'}>
    <button type="button" aria-label="Use one fewer game" disabled={count <= 1} onClick={() => step(-1)}><Minus size={11}/></button>
    <input type="number" aria-label="Number of recent games" title={`Choose 1–${MAX_GAME_COUNT} games. ${available} available in this history.`} min="1" max={MAX_GAME_COUNT} step="1" placeholder="—" value={draft ?? (value === 'max' && !available ? '' : count)} aria-invalid={invalid} onFocus={() => onDraft(value === 'max' && !available ? '' : String(count))} onChange={event => { onDraft(event.target.value); const next = parseGameCount(event.target.value); if (next !== null) onChange(next); }} onBlur={() => onDraft(null)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
    <button type="button" aria-label="Use one more game" disabled={count >= MAX_GAME_COUNT} onClick={() => step(1)}><Plus size={11}/></button>
  </div>;
}
export function NbaGameCount(props: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  return <NbaGameCountStepper {...props} draft={draft} onDraft={setDraft}/>;
}
