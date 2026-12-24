import React from 'react';
import { createPortal } from 'react-dom';
import { gameTooltipPosition, type TooltipPoint } from '../../lib/nbaGameDetails';

type Props = { id: string; anchor: SVGGraphicsElement; pointer: TooltipPoint | null; children: React.ReactNode; onEnter: () => void; onLeave: () => void; onDismiss: () => void };

export function NbaGameTooltip({ id, anchor, pointer, children, onEnter, onLeave, onDismiss }: Props) {
  const card = React.useRef<HTMLDivElement>(null);
  const cursor = React.useRef(pointer);
  React.useLayoutEffect(() => { cursor.current = pointer; }, [pointer, anchor]);
  const followsCursor = pointer !== null;
  React.useLayoutEffect(() => {
    let frame: number | null = null;
    let size = { width: 0, height: 0 };
    const place = () => {
      frame = null;
      if (!card.current || !anchor.isConnected) { onDismiss(); return; }
      const bounds = anchor.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > window.innerHeight || bounds.right < 0 || bounds.left > window.innerWidth) { onDismiss(); return; }
      const position = gameTooltipPosition(bounds, size, { width: window.innerWidth, height: window.innerHeight }, cursor.current);
      card.current.style.transform = `translate3d(${position.left}px, ${position.top}px, 0)`;
      card.current.style.visibility = 'visible';
    };
    const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(place); };
    const measure = () => { if (card.current) size = card.current.getBoundingClientRect(); schedule(); };
    const move = (event: PointerEvent) => {
      if (!followsCursor || event.pointerType === 'touch' || !(event.target instanceof Node) || !anchor.contains(event.target)) return;
      cursor.current = { x: event.clientX, y: event.clientY };
      schedule();
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && card.current?.contains(event.target)) return;
      if (followsCursor) onDismiss();
      else schedule();
    };
    if (card.current) size = card.current.getBoundingClientRect();
    place();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (card.current) observer?.observe(card.current);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', scroll, true);
    return () => { if (frame !== null) window.cancelAnimationFrame(frame); observer?.disconnect(); window.removeEventListener('pointermove', move); window.removeEventListener('resize', measure); window.removeEventListener('scroll', scroll, true); };
  }, [anchor, children, followsCursor, onDismiss]);

  return createPortal(<div ref={card} id={id} role="tooltip" className="nba-game-tooltip" data-follow-cursor={followsCursor} style={{ left: 0, top: 0, visibility: 'hidden' }} onPointerEnter={onEnter} onPointerLeave={onLeave}>
    {children}
  </div>, document.body);
}
