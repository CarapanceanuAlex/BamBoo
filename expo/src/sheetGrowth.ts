// Pure math for the comments sheet, which opens at a base height and grows (Instagram style) up to an expanded one.
// `extra` is how many px the sheet has grown past its base height (0 to `max`). Marked as worklets: they run on the UI thread.

export const EXPANDED_RATIO = 0.92;
// Past this share of the base height, or this fast (px/s), a downward drag closes the sheet.
export const CLOSE_RATIO = 0.25;
export const CLOSE_VELOCITY = 800;

// The full height: 92% of the screen, never into the status bar, never below the base height.
export function expandedHeight(
  screenHeight: number,
  topInset: number,
  baseHeight: number,
  margin = 8,
): number {
  "worklet";
  const full = Math.min(
    Math.round(screenHeight * EXPANDED_RATIO),
    screenHeight - topInset - margin,
  );
  return Math.max(full, baseHeight);
}

// A list scrolled `delta` px down from where the finger took hold: the sheet takes it first, the list only gets what is left.
export function growOnScroll(
  extra: number,
  delta: number,
  max: number,
): { extra: number; leftover: number } {
  "worklet";
  const room = Math.max(max - extra, 0);
  if (delta <= room) return { extra: extra + Math.max(delta, 0), leftover: 0 };
  return { extra: extra + room, leftover: delta - room };
}

// While the handle is dragged: the growth follows the finger (up grows), and `pull` is how far the sheet is dragged below its base height.
export function followDrag(
  startExtra: number,
  translationY: number,
  max: number,
): { extra: number; pull: number } {
  "worklet";
  const target = startExtra - translationY;
  return {
    extra: Math.min(Math.max(target, 0), max),
    pull: Math.max(-target, 0),
  };
}

export type Settle = { kind: "close" } | { kind: "snap"; extra: number };

// Where a released drag ends. A drag that started above the base height always stops at the base height at most (it never
// closes from there); a drag that started at the base height closes when it goes further down or is fast.
export function settleDrag(args: {
  startExtra: number;
  translationY: number;
  velocityY: number;
  base: number;
  max: number;
}): Settle {
  "worklet";
  const { startExtra, translationY, velocityY, base, max } = args;
  const final = startExtra - translationY;
  if (velocityY < -CLOSE_VELOCITY) return { kind: "snap", extra: max };
  if (velocityY > CLOSE_VELOCITY) {
    return startExtra > 0 ? { kind: "snap", extra: 0 } : { kind: "close" };
  }
  if (startExtra === 0 && final < -base * CLOSE_RATIO) return { kind: "close" };
  return { kind: "snap", extra: final > max / 2 ? max : 0 };
}
