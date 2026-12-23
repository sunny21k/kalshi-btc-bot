export const LINE_MIN = 0;
export const LINE_MAX = 200;
export const LINE_STEP = .5;
export const LINE_DRAG_PIXELS = 8;

export function snapLine(value: number) {
  return Math.min(LINE_MAX, Math.max(LINE_MIN, Math.round(value / LINE_STEP) * LINE_STEP));
}

export function lineFromDrag(start: number, deltaY: number) {
  const steps = Math.trunc(deltaY / LINE_DRAG_PIXELS);
  return steps ? snapLine(start - steps * LINE_STEP) : start;
}

export function lineFromKey(value: number, key: string): number | null {
  if (key === 'Home') return LINE_MIN;
  if (key === 'End') return LINE_MAX;
  if (key === 'ArrowUp' || key === 'ArrowRight') return snapLine(value + LINE_STEP);
  if (key === 'ArrowDown' || key === 'ArrowLeft') return snapLine(value - LINE_STEP);
  if (key === 'PageUp') return snapLine(value + 5);
  if (key === 'PageDown') return snapLine(value - 5);
  return null;
}
