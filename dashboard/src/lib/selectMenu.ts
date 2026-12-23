export function nextOptionIndex(index: number, key: string, count: number) {
  if (!count) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  if (key === 'ArrowDown') return (index + 1 + count) % count;
  if (key === 'ArrowUp') return (index - 1 + count) % count;
  return index;
}

export function findOptionIndex(labels: string[], query: string, start = 0) {
  for (let offset = 0; offset < labels.length; offset++) {
    const index = (start + offset) % labels.length;
    if (labels[index].toLowerCase().startsWith(query.toLowerCase())) return index;
  }
  return -1;
}
