// The maths of swiping between tabs, as expo/src/tabSwipe.ts. Positions are in tab units.

// Finger travel before the swipe starts / vertical travel that hands the touch to the page.
const swipeActivatePx = 20.0;
const swipeFailPx = 12.0;
// Release past this share of the width, or faster than this (px/s), switches tab.
const swipeDistanceRatio = 1 / 3;
const swipeFlickVelocity = 600.0;
// Past the first or last tab the page follows the finger at this share only.
const _rubberRatio = 0.3;

// The tab next to `index` in direction `dir` (1 = right of it), or null at the ends.
int? neighbourIndex(int index, int dir, int count) {
  final next = index + dir;
  return next < 0 || next >= count ? null : next;
}

// Page position while dragging `dx` px from tab `start`: within one tab of it, resisting at ends.
double dragPosition(int start, double dx, double width, int count) {
  final raw = (start - dx / width).clamp(start - 1.0, start + 1.0);
  if (raw < 0) return raw * _rubberRatio;
  final last = count - 1;
  if (raw > last) return last + (raw - last) * _rubberRatio;
  return raw;
}

// Tab to land on after release; `start` means spring back.
int releaseTarget(int start, double dx, double vx, double width, int count) {
  final far = dx.abs() > width * swipeDistanceRatio;
  // A flick only counts when it goes the way the finger travelled.
  final fast = vx.abs() > swipeFlickVelocity && vx * dx > 0;
  if (!far && !fast) return start;
  return neighbourIndex(start, dx < 0 ? 1 : -1, count) ?? start;
}
