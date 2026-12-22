export type NumberRange = [number, number];

export function rangeLimit(maximum: number, step = 1) {
  return Number.isFinite(maximum) && step > 0 ? Math.max(0, Math.ceil(maximum / step) * step) : 0;
}
export function normalizeNumberRange(value: NumberRange, maximum: number, step = 1): NumberRange {
  const cap = rangeLimit(maximum, step);
  const snap = (number: number) => Math.min(cap, Math.max(0, Math.round(number / step) * step));
  const upper = Number.isFinite(value[1]) ? snap(value[1]) : cap;
  return [Math.min(upper, Number.isFinite(value[0]) ? snap(value[0]) : 0), upper];
}
export function moveNumberRangeHandle(value: NumberRange, handle: 'lower' | 'upper', next: number, maximum: number, step = 1): NumberRange {
  const [lower, upper] = normalizeNumberRange(value, maximum, step);
  if (!Number.isFinite(next)) return [lower, upper];
  const number = Math.min(rangeLimit(maximum, step), Math.max(0, Math.round(next / step) * step));
  return handle === 'lower' ? [Math.min(number, upper), upper] : [lower, Math.max(number, lower)];
}
