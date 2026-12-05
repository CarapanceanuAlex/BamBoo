export type Point = { x: number; y: number };

// Quadratic Bezier from a to b. `lift` pushes the control point up, `side` sideways,
// so each bundle bursts out on its own curve before it homes in on the counter.
export function arcPoint(
  a: Point,
  b: Point,
  t: number,
  lift: number,
  side: number,
): Point {
  "worklet";
  const cx = (a.x + b.x) / 2 + side;
  const cy = Math.min(a.y, b.y) - lift;
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * cx + t * t * b.x,
    y: u * u * a.y + 2 * u * t * cy + t * t * b.y,
  };
}

// The number the counter shows once `arrived` of `total` bundles have landed.
export function countUpValue(
  from: number,
  to: number,
  arrived: number,
  total: number,
): number {
  if (total <= 0 || arrived >= total) return to;
  if (arrived <= 0) return from;
  return from + Math.round(((to - from) * arrived) / total);
}

// Deterministic spread in [-1, 1] for bundle `index` of `total`, so bursts look alike run to run.
export function spreadFor(index: number, total: number): number {
  if (total <= 1) return 0;
  return (index / (total - 1)) * 2 - 1;
}

// Sprites for a credit of `amount`: 8 for the daily 5, growing slowly, never more than 16.
export function bundleCount(amount: number): number {
  if (amount <= 5) return 8;
  return Math.min(16, 8 + Math.ceil(Math.log2(amount / 5)));
}
