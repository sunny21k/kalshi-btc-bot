// Keep every game in one chart. Thin out axis labels independently of bars.
export function nbaChartLayout(count: number, availableWidth: number, workspace = true) {
  const width = Math.max(160, Math.round(availableWidth));
  const height = workspace ? 240 : 210;
  const baseline = height - (workspace ? 64 : 32);
  const step = (width - 70) / Math.max(1, count);
  const stride = Math.max(1, Math.ceil(54 / step));
  const labels = new Set<number>();
  let last = 0;
  for (let index = 0; index < count; index += stride) { labels.add(index); last = index; }
  if (count > 0 && !labels.has(count - 1)) {
    if ((count - 1 - last) * step < 54) labels.delete(last);
    labels.add(count - 1);
  }
  const dense = workspace && count > labels.size;
  return { width, height, dense, baseline, step, labels, showValues: step >= 24, logoSize: workspace ? 22 : 18 };
}
