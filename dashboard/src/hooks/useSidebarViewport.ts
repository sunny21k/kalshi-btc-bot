import React from 'react';
import { sidebarViewportHeight } from '../lib/nbaFilters';

export function useSidebarViewport(ref: React.RefObject<HTMLElement | null>) {
  React.useEffect(() => {
    const node = ref.current;
    if (!node) return;
    let frame: number | null = null;
    const measure = () => {
      frame = null;
      const height = sidebarViewportHeight(window.innerHeight, node.getBoundingClientRect().top);
      if (node.style.getPropertyValue('--nba-sidebar-height') !== `${height}px`) node.style.setProperty('--nba-sidebar-height', `${height}px`);
    };
    const schedule = () => { if (frame === null) frame = window.requestAnimationFrame(measure); };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    observer?.observe(node);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, { passive: true });
    return () => { if (frame !== null) window.cancelAnimationFrame(frame); observer?.disconnect(); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule); };
  }, [ref]);
}
