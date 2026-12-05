// Pure helpers for the leaf gust: a fast swipe anywhere blows a burst of leaves across the screen.

export type GustDirection = "left" | "right" | "up" | "down";

export type TouchSample = { x: number; y: number; t: number };

// A swipe counts when it travelled this far in total and moved this fast (px/s) at the end.
export const gustMinDistance = 60;
export const gustMinSpeed = 900;
// Speed is read over the last part of the swipe, so a slow drag ending in a flick still counts.
const speedWindowMs = 100;

// Direction of a fast swipe from its samples (oldest first), or null for taps, slow drags and scrolls.
export function readGust(
  samples: TouchSample[],
  minDistance = gustMinDistance,
): GustDirection | null {
  if (samples.length < 2) return null;
  const first = samples[0];
  const last = samples[samples.length - 1];
  const dx = last.x - first.x;
  const dy = last.y - first.y;
  if (Math.hypot(dx, dy) < minDistance) return null;
  const from =
    samples.find((s) => s.t >= last.t - speedWindowMs && s !== last) ?? first;
  const ms = last.t - from.t;
  if (ms <= 0) return null;
  const speed = (Math.hypot(last.x - from.x, last.y - from.y) / ms) * 1000;
  if (speed < gustMinSpeed) return null;
  return directionOf(dx, dy);
}

function directionOf(dx: number, dy: number): GustDirection {
  return Math.abs(dx) >= Math.abs(dy)
    ? dx < 0
      ? "left"
      : "right"
    : dy < 0
      ? "up"
      : "down";
}

// Same rule for a Gesture Handler drag that just ended: total travel and release velocity (px/s).
export function readFling(
  dx: number,
  dy: number,
  vx: number,
  vy: number,
): GustDirection | null {
  if (Math.hypot(dx, dy) < gustMinDistance) return null;
  if (Math.hypot(vx, vy) < gustMinSpeed) return null;
  return directionOf(dx, dy);
}

export type LeafSpec = {
  size: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  // Side-to-side flutter across the path: amplitude in px and number of half waves.
  sway: number;
  waves: number;
  startAngle: number;
  spin: number;
  delay: number;
  duration: number;
};

export const gustLeafCount = 12;
export const gustMaxMs = 1600;

// Leaves blow the way the finger moved: a swipe to the left brings them in from the right edge.
// They cover a third to two thirds of the screen and fade out on the way, never reaching the far side.
export function gustLeaves(
  direction: GustDirection,
  width: number,
  height: number,
  count = gustLeafCount,
  random: () => number = Math.random,
): LeafSpec[] {
  const between = (a: number, b: number) => a + (b - a) * random();
  const horizontal = direction === "left" || direction === "right";
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const across = horizontal ? width : height;
  const side = horizontal ? height : width;
  return Array.from({ length: count }, () => {
    // Mostly small leaves with a few big ones.
    const size = Math.round(14 + Math.pow(random(), 1.8) * 58);
    const lane = between(-0.05, 1.05) * side - size / 2;
    const start = sign > 0 ? -size - between(0, 40) : across + between(0, 40);
    const end = start + sign * (between(0.35, 0.65) * across + size);
    const drift = between(-0.15, 0.15) * side;
    const delay = Math.round(between(0, 250));
    const duration = Math.round(between(900, gustMaxMs - 250));
    return {
      size,
      fromX: horizontal ? start : lane,
      fromY: horizontal ? lane : start,
      toX: horizontal ? end : lane + drift,
      toY: horizontal ? lane + drift : end,
      sway: between(10, 40),
      waves: Math.round(between(1, 4)),
      startAngle: between(0, 360),
      spin: between(180, 720) * (random() < 0.5 ? -1 : 1),
      delay,
      duration: Math.min(duration, gustMaxMs - delay),
    };
  });
}
