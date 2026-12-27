import React from 'react';
import { barMotion, CHART_MOTION_MS, type BarGeometry } from '../lib/chartMotion';

type Frame = { geometry: BarGeometry; node: SVGGElement };
type Snapshot = { revision: string; identity: string; layer: SVGGElement; frames: Map<string, Frame> };
const OPTIONS: KeyframeAnimationOptions = { duration: CHART_MOTION_MS, easing: 'cubic-bezier(.22,.7,.3,1)' };
function readFrames(layer: SVGGElement) {
  const frames = new Map<string, Frame>();
  layer.querySelectorAll<SVGGElement>('[data-chart-key]').forEach(node => {
    const rect = node.querySelector<SVGRectElement>('[data-bar-body]');
    const key = node.dataset.chartKey;
    if (rect && key) frames.set(key, { node, geometry: { x: Number(rect.getAttribute('x')), y: Number(rect.getAttribute('y')), width: Number(rect.getAttribute('width')), height: Number(rect.getAttribute('height')) } });
  });
  return frames;
}
function makeGhost(node: SVGGElement) {
  const ghost = node.cloneNode(true) as SVGGElement;
  [ghost, ...ghost.querySelectorAll('*')].forEach(element => {
    for (const attribute of ['id', 'role', 'tabindex', 'aria-describedby', 'aria-pressed', 'data-nba-game', 'data-chart-key']) element.removeAttribute(attribute);
    (element as SVGElement).style.pointerEvents = 'none';
  });
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.pointerEvents = 'none';
  return ghost;
}

export function useNbaChartMotion(root: React.RefObject<HTMLDivElement | null>, revision: string, identity: string, width?: number) {
  const previous = React.useRef<Snapshot | null>(null);
  const running = React.useRef<Animation[]>([]);
  const exits = React.useRef<SVGGElement | null>(null);
  const clear = React.useCallback(() => { running.current.forEach(animation => animation.cancel()); running.current = []; exits.current?.remove(); exits.current = null; }, []);
  React.useLayoutEffect(() => {
    const layer = root.current?.querySelector<SVGGElement>('.nba-chart-bars');
    if (!layer) return;
    const interruptedFade = running.current.some(animation => animation.playState === 'running' && (animation.effect as KeyframeEffect | null)?.target === layer);
    const currentOpacity = interruptedFade ? Number(window.getComputedStyle(layer).opacity) : 0;
    clear();
    if (typeof layer.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { previous.current = null; return; }
    const frames = readFrames(layer);
    const saved = previous.current;
    const snapshot = layer.cloneNode(true) as SVGGElement;
    previous.current = { revision, identity, layer: snapshot, frames: readFrames(snapshot) };
    if (saved?.revision === revision && saved.identity === identity) return;
    const animate = (node: Element, keyframes: Keyframe[], duration = CHART_MOTION_MS) => {
      const animation = node.animate(keyframes, { ...OPTIONS, duration });
      running.current.push(animation);
      return animation;
    };
    const old = saved?.identity === identity ? saved.frames : new Map<string, Frame>();
    const removed = [...(saved?.frames ?? new Map<string, Frame>())].filter(([key]) => !frames.has(key) || saved?.identity !== identity);
    const changed = !saved || saved.identity !== identity || removed.length > 0 || [...frames].some(([key, frame]) => !old.has(key) || barMotion(old.get(key)!.geometry, frame.geometry).changed);
    if (!changed) return;
    const exitLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    exitLayer.setAttribute('aria-hidden', 'true');
    exitLayer.style.pointerEvents = 'none';
    layer.after(exitLayer);
    exits.current = exitLayer;
    const finishExit = (ghost: SVGGElement) => { const animation = animate(ghost, [{ opacity: 1 }, { opacity: 0 }]); animation.onfinish = () => ghost.remove(); };
    if (Math.max(frames.size, saved?.frames.size ?? 0) > 240) {
      if (saved) { const ghost = makeGhost(saved.layer); exitLayer.append(ghost); finishExit(ghost); }
      animate(layer, [{ opacity: Number.isFinite(currentOpacity) ? currentOpacity : 0 }, { opacity: 1 }]);
      return;
    }
    for (const [, frame] of removed) {
      const ghost = makeGhost(frame.node);
      exitLayer.append(ghost);
      finishExit(ghost);
      const body = ghost.querySelector<SVGRectElement>('[data-bar-body]');
      const origin = `${frame.geometry.x + frame.geometry.width / 2}px ${frame.geometry.y + frame.geometry.height}px`;
      if (body) animate(body, [{ transform: 'scaleY(1)', transformOrigin: origin, transformBox: 'view-box' }, { transform: 'scaleY(.08)', transformOrigin: origin, transformBox: 'view-box' }]);
    }
    for (const [key, frame] of frames) {
      const rect = frame.node.querySelector<SVGRectElement>('[data-bar-body]')!;
      const prior = old.get(key);
      const origin = `${frame.geometry.x + frame.geometry.width / 2}px ${frame.geometry.y + frame.geometry.height}px`;
      if (!prior) {
        animate(frame.node, [{ opacity: 0 }, { opacity: 1 }]);
        animate(rect, [{ transform: 'scaleY(.08)', transformOrigin: origin, transformBox: 'view-box' }, { transform: 'scaleY(1)', transformOrigin: origin, transformBox: 'view-box' }]);
      } else {
        const motion = barMotion(prior.geometry, frame.geometry);
        if (!motion.changed) continue;
        animate(frame.node, [{ transform: `translateX(${motion.x}px)` }, { transform: 'translateX(0)' }]);
        animate(rect, [{ transform: `translateY(${motion.y}px) scale(${motion.scaleX},${motion.scaleY})`, transformOrigin: motion.origin, transformBox: 'view-box' }, { transform: 'translateY(0) scale(1)', transformOrigin: motion.origin, transformBox: 'view-box' }]);
      }
    }
  }, [revision, identity, width, root, clear]);
  React.useLayoutEffect(() => () => { clear(); previous.current = null; }, [clear]);
}
