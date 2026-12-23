import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { MAX_GAME_COUNT, parseGameCount } from '../../lib/nbaFilters';
import type { ResearchWindow } from '../../types/sports';
import { usePressRepeat } from '../../hooks/usePressRepeat';

type Props = { value: ResearchWindow; available: number; onChange: (value: ResearchWindow) => void };
type StepperProps = Props & { draft: string | null; onDraft: (value: string | null) => void; press?: (direction: -1 | 1) => React.ButtonHTMLAttributes<HTMLButtonElement> };

export function NbaGameCountStepper({ value, available, onChange, draft, onDraft, press }: StepperProps) {
  const base = Math.max(0, Math.min(MAX_GAME_COUNT, value === 'max' ? available : value));
  const count = Math.max(1, base);
  const invalid = draft !== null && parseGameCount(draft) === null;
  const step = (offset: number) => { onDraft(null); onChange(Math.min(MAX_GAME_COUNT, Math.max(1, base + offset))); };
  return <div className="nba-game-count" data-active={value !== 'max'}>
    <button type="button" aria-label="Use one fewer game" title="Hold to decrease faster" disabled={count <= 1} onClick={() => step(-1)} {...press?.(-1)}><Minus size={11}/></button>
    <input type="number" aria-label="Number of recent games" title={`Choose 1–${MAX_GAME_COUNT} games. ${Math.min(available, MAX_GAME_COUNT)} available within this limit.`} min="1" max={MAX_GAME_COUNT} step="1" placeholder="—" value={draft ?? (value === 'max' && !available ? '' : count)} aria-invalid={invalid} onFocus={() => onDraft(value === 'max' && !available ? '' : String(count))} onChange={event => { onDraft(event.target.value); const next = parseGameCount(event.target.value); if (next !== null) onChange(next); }} onBlur={() => onDraft(null)} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}/>
    <button type="button" aria-label="Use one more game" title="Hold to increase faster" disabled={count >= MAX_GAME_COUNT} onClick={() => step(1)} {...press?.(1)}><Plus size={11}/></button>
  </div>;
}
export function NbaGameCount(props: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const current = React.useRef(0);
  current.current = Math.min(MAX_GAME_COUNT, props.value === 'max' ? props.available : props.value);
  const press = usePressRepeat(offset => {
    const next = Math.min(MAX_GAME_COUNT, Math.max(1, current.current + offset));
    if (next === current.current) return false;
    current.current = next;
    setDraft(null);
    props.onChange(next);
    return next > 1 && next < MAX_GAME_COUNT;
  });
  return <NbaGameCountStepper {...props} draft={draft} onDraft={setDraft} press={press}/>;
}
