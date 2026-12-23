import React from 'react';
import { createPressRepeater } from '../lib/pressRepeat';

export function usePressRepeat(onStep: (offset: number) => boolean) {
  const latest = React.useRef(onStep);
  latest.current = onStep;
  const controller = React.useRef<ReturnType<typeof createPressRepeater> | null>(null);
  if (!controller.current) controller.current = createPressRepeater(offset => latest.current(offset));
  const stop = React.useCallback(() => controller.current?.stop(), []);
  React.useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    window.addEventListener('blur', stop);
    document.addEventListener('visibilitychange', hide);
    return () => { stop(); window.removeEventListener('blur', stop); document.removeEventListener('visibilitychange', hide); };
  }, [stop]);
  return (direction: -1 | 1): React.ButtonHTMLAttributes<HTMLButtonElement> => ({
    onPointerDown: event => {
      if (event.button !== 0 || event.isPrimary === false) return;
      event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      controller.current?.start(direction);
    },
    onPointerUp: event => { stop(); if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); },
    onPointerCancel: stop,
    onLostPointerCapture: stop,
    onBlur: stop,
    onClick: event => { if (event.detail === 0) latest.current(direction); },
    onKeyDown: event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); if (!event.repeat) controller.current?.start(direction); } },
    onKeyUp: event => { if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); stop(); } },
  });
}
