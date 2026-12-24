import React from 'react';
import { createPortal } from 'react-dom';
import { gameTooltipPosition } from '../../lib/nbaGameDetails';

type Props = { id: string; anchor: SVGGraphicsElement; children: React.ReactNode; onEnter: () => void; onLeave: () => void; onDismiss: () => void };

export function NbaGameTooltip({ id, anchor, children, onEnter, onLeave, onDismiss }: Props) {
  const card = React.useRef<HTMLDivElement>(null);
  const [position, setPosition] = React.useState<{ left: number; top: number } | null>(null);
  React.useLayoutEffect(() => {
    const place = () => {
      if (!card.current || !anchor.isConnected) { onDismiss(); return; }
      const bounds = anchor.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight || bounds.right < 0 || bounds.left > window.innerWidth) { onDismiss(); return; }
      setPosition(gameTooltipPosition(bounds, card.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }));
    };
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
    if (card.current) observer?.observe(card.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { observer?.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [anchor, children, onDismiss]);

  return createPortal(<div ref={card} id={id} role="tooltip" className="nba-game-tooltip" style={{ left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' }} onPointerEnter={onEnter} onPointerLeave={onLeave}>
    {children}<p className="nba-tooltip-hint">Click a bar to keep its details below. Esc closes this preview.</p>
  </div>, document.body);
}
