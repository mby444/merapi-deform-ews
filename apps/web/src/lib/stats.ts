/** Interval Wilson 95% untuk proporsi; null bila tidak ada sampel (BR-07). */
export function wilsonInterval(proportion: number | null, n: number): [number, number] | null {
  if (proportion === null || n <= 0) return null;
  const z = 1.959964;
  const denominator = 1 + (z * z) / n;
  const center = (proportion + (z * z) / (2 * n)) / denominator;
  const half = (z / denominator) * Math.sqrt((proportion * (1 - proportion)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, center - half), Math.min(1, center + half)];
}
