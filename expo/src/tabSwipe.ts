// Pure helpers for swiping between tabs. They are worklets so the gesture can call them on the UI thread.

// Tab order; keep in step with `tabs` in components/BottomNav.tsx and the screens in app/(tabs)/_layout.tsx.
export const tabRoutes = [
  "discover",
  "matches",
  "mood",
  "shop",
  "account",
] as const;

// Tab switch duration; keep in step with `transitionSpec` in `app/(tabs)/_layout.tsx`.
export const tabTransitionMs = 250;

// Finger travel before the swipe starts / vertical travel that hands the touch to the page scroll.
export const swipeActivatePx = 20;
export const swipeFailPx = 12;
// Release past this share of the width, or faster than `swipeFlickVelocity` (px/s), switches tab.
export const swipeDistanceRatio = 1 / 3;
export const swipeFlickVelocity = 600;
// Past the first or last tab the page follows the finger at this share only.
const rubberRatio = 0.3;

// The tab next to `index` in direction `dir` (1 = right of it), or null at the ends.
export function neighbourIndex(index: number, dir: -1 | 1, count: number) {
  "worklet";
  const next = index + dir;
  return next < 0 || next >= count ? null : next;
}

// Page position in tab units while dragging: `dx` px of finger travel from tab `start`.
// Stays within one tab of `start`; edges without a neighbour resist.
export function dragPosition(
  start: number,
  dx: number,
  width: number,
  count: number,
) {
  "worklet";
  const raw = Math.min(start + 1, Math.max(start - 1, start - dx / width));
  if (raw < 0) return raw * rubberRatio;
  const last = count - 1;
  if (raw > last) return last + (raw - last) * rubberRatio;
  return raw;
}

// Tab to land on after release (`dx` finger travel in px, `vx` velocity in px/s); `start` means spring back.
export function releaseTarget(
  start: number,
  dx: number,
  vx: number,
  width: number,
  count: number,
) {
  "worklet";
  const far = Math.abs(dx) > width * swipeDistanceRatio;
  // A flick only counts when it goes the way the finger travelled.
  const fast = Math.abs(vx) > swipeFlickVelocity && vx * dx > 0;
  if (!far && !fast) return start;
  const dir = dx < 0 ? 1 : -1;
  return neighbourIndex(start, dir, count) ?? start;
}

// `rects` is a flat list of x, y, width, height quadruples.
export function pointInRects(rects: number[], x: number, y: number) {
  "worklet";
  for (let i = 0; i + 3 < rects.length; i += 4) {
    if (
      x >= rects[i] &&
      x <= rects[i] + rects[i + 2] &&
      y >= rects[i + 1] &&
      y <= rects[i + 1] + rects[i + 3]
    )
      return true;
  }
  return false;
}
