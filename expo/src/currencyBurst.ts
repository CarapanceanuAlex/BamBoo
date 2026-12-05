// Pure helpers for the purchase burst: the bought currency rises from the bottom of the screen to the top.

export type RiseSpec = {
  size: number;
  x: number;
  fromY: number;
  toY: number;
  // Side-to-side drift on the way up: amplitude in px and number of half waves.
  sway: number;
  waves: number;
  startAngle: number;
  spin: number;
  delay: number;
  duration: number;
};

export const burstCount = 22;
export const burstMaxMs = 2600;

// `count` pieces spread across the width, starting just below the bottom edge and leaving past the top.
export function risingPieces(
  width: number,
  height: number,
  count = burstCount,
  random: () => number = Math.random,
): RiseSpec[] {
  const between = (a: number, b: number) => a + (b - a) * random();
  return Array.from({ length: count }, () => {
    // Mostly mid-size with a few big ones.
    const size = Math.round(22 + Math.pow(random(), 1.6) * 42);
    const delay = Math.round(between(0, 700));
    const duration = Math.round(between(1300, burstMaxMs - 700));
    return {
      size,
      x: between(0, 1) * (width - size),
      fromY: height + between(0, 40),
      toY: -size - between(0, 40),
      sway: between(8, 30),
      waves: Math.round(between(1, 3)),
      startAngle: between(-25, 25),
      spin: between(-60, 60),
      delay,
      duration,
    };
  });
}
