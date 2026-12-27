export type BarGeometry = { x: number; y: number; width: number; height: number };
export const CHART_MOTION_MS = 135;
export function barMotion(previous: BarGeometry, next: BarGeometry) {
  return {
    x: previous.x + previous.width / 2 - next.x - next.width / 2,
    y: previous.y + previous.height - next.y - next.height,
    scaleX: previous.width / Math.max(.01, next.width),
    scaleY: previous.height / Math.max(.01, next.height),
    origin: `${next.x + next.width / 2}px ${next.y + next.height}px`,
    changed: (['x', 'y', 'width', 'height'] as const).some(key => Math.abs(previous[key] - next[key]) > .2),
  };
}
