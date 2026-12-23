import React from 'react';
import { ChevronsUpDown } from 'lucide-react';
import { LINE_MAX, LINE_MIN, lineFromDrag, lineFromKey } from '../../lib/lineDrag';

type Props = { value: number | null; label: string; unit?: string; onChange: (value: number) => void; onStart?: () => void; compact?: boolean };
type Drag = { pointer: number; y: number; start: number; last: number; target: HTMLButtonElement };

export function LineScrubber({ value, label, unit, onChange, onStart, compact = false }: Props) {
  const drag = React.useRef<Drag | null>(null);
  const latest = React.useRef({ onChange, onStart });
  latest.current = { onChange, onStart };
  const [dragging, setDragging] = React.useState(false);
  const finish = (cancel = false) => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    if (!state) return;
    if (cancel && state.last !== state.start) latest.current.onChange(state.start);
    if (state.target.hasPointerCapture(state.pointer)) state.target.releasePointerCapture(state.pointer);
  };

  React.useEffect(() => () => {
    const state = drag.current;
    drag.current = null;
    if (state?.target.hasPointerCapture(state.pointer)) state.target.releasePointerCapture(state.pointer);
  }, []);

  return (
    <button type="button" role="slider" className={`line-scrubber${compact ? ' line-scrubber-compact' : ''}`} disabled={value === null} aria-label={label} aria-orientation="vertical" aria-valuemin={LINE_MIN} aria-valuemax={LINE_MAX} aria-valuenow={value ?? undefined} aria-valuetext={value === null ? 'Enter a comparison line' : `${value.toFixed(1)}${unit ? ` ${unit}` : ''}; drag up or down`} title="Drag up to raise the line, down to lower it. Arrow keys adjust by 0.5." data-dragging={dragging} onPointerDown={event => {
      if (value === null || event.button !== 0 || drag.current) return;
      event.preventDefault();
      event.currentTarget.focus();
      latest.current.onStart?.();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { pointer: event.pointerId, y: event.clientY, start: value, last: value, target: event.currentTarget };
      setDragging(true);
    }} onPointerMove={event => {
      const state = drag.current;
      if (!state || state.pointer !== event.pointerId) return;
      const next = lineFromDrag(state.start, event.clientY - state.y);
      if (state.last !== next) { state.last = next; latest.current.onChange(next); }
    }} onPointerUp={event => { if (drag.current?.pointer === event.pointerId) finish(); }} onPointerCancel={event => { if (drag.current?.pointer === event.pointerId) finish(true); }} onLostPointerCapture={event => { if (drag.current?.pointer === event.pointerId) { drag.current = null; setDragging(false); } }} onKeyDown={event => {
      if (value === null) return;
      const next = lineFromKey(value, event.key);
      if (next !== null) { event.preventDefault(); latest.current.onStart?.(); latest.current.onChange(next); }
      else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); latest.current.onStart?.(); }
    }}>
      <span>{value === null ? '—' : value.toFixed(1)}</span>{unit && <small>{unit}</small>}<ChevronsUpDown size={compact ? 11 : 12}/>
    </button>
  );
}
