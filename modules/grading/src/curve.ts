import type { CurveAt } from './contract.ts';

/** Monotone cubic interpolation, by Fritsch and Carlson: smooth, and never past the points around it. */
export const curveAt: CurveAt = (points, x) => {
  const first = points[0], last = points.at(-1);
  if (!first || !last) return x;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  const right = points.findIndex(([place]) => place > x), from = points[right - 1] ?? first, to = points[right] ?? last;
  const steepness = (a = first, b = last) => (b[1] - a[1]) / Math.max(b[0] - a[0], 1e-6);
  const middle = steepness(from, to), before = right > 1 ? steepness(points[right - 2], from) : middle, after = right < points.length - 1 ? steepness(to, points[right + 1]) : middle;
  /** Level at the top of a hill, and otherwise between both sides but never too steep. */
  const slopeBetween = (one: number, other: number) => one * other <= 0 ? 0 : Math.sign(one) * Math.min(Math.abs(one + other) / 2, 3 * Math.min(Math.abs(one), Math.abs(other)));
  const wide = to[0] - from[0], t = (x - from[0]) / wide, start = slopeBetween(before, middle) * wide, end = slopeBetween(middle, after) * wide;
  return (2 * t ** 3 - 3 * t ** 2 + 1) * from[1] + (t ** 3 - 2 * t ** 2 + t) * start + (3 * t ** 2 - 2 * t ** 3) * to[1] + (t ** 3 - t ** 2) * end;
};
