// Keep every game in one chart. Thin out axis labels independently of bars.
export function nbaChartLayout(count: number, availableWidth: number, workspace = true) {
  const width = Math.max(160, Math.round(availableWidth));
  const height = workspace ? 240 : 210;
  const dense = workspace && count > 50;
  const baseline = height - (workspace && !dense ? 64 : 32);
  const step = (width - 70) / Math.max(1, count);
  const labelBudget = Math.max(2, Math.floor((width - 70) / 46));
  const labelCount = Math.min(count, labelBudget);
  const labels = new Set<number>();
  if (!dense) for (let index = 0; index < labelCount; index++) labels.add(labelCount === 1 ? 0 : Math.round(index * (count - 1) / (labelCount - 1)));
  return { width, height, dense, baseline, step, labels, showValues: step >= 18, logoSize: Math.min(24, Math.max(16, step * .65)) };
}
