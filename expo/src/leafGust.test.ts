import { gustLeaves, gustMaxMs, readFling, readGust } from "./leafGust";

const swipe = (dx: number, dy: number, ms: number) => [
  { x: 100, y: 300, t: 0 },
  { x: 100 + dx / 2, y: 300 + dy / 2, t: ms / 2 },
  { x: 100 + dx, y: 300 + dy, t: ms },
];

describe("readGust", () => {
  it("reads the direction of a fast swipe", () => {
    expect(readGust(swipe(-200, 10, 120))).toBe("left");
    expect(readGust(swipe(200, -20, 120))).toBe("right");
    expect(readGust(swipe(5, -220, 120))).toBe("up");
    expect(readGust(swipe(-30, 220, 120))).toBe("down");
  });

  it("ignores taps, short moves and slow drags", () => {
    expect(readGust([{ x: 1, y: 1, t: 0 }])).toBeNull();
    expect(readGust(swipe(30, 0, 20))).toBeNull();
    expect(readGust(swipe(200, 0, 1000))).toBeNull();
  });

  it("measures speed at the end of the swipe", () => {
    const slowThenFlick = [
      { x: 0, y: 0, t: 0 },
      { x: 20, y: 0, t: 800 },
      { x: 140, y: 0, t: 880 },
    ];
    expect(readGust(slowThenFlick)).toBe("right");
  });
});

describe("readFling", () => {
  it("reads a fast drag that ended", () => {
    expect(readFling(-150, 20, -1500, 0)).toBe("left");
    expect(readFling(10, 200, 0, 1200)).toBe("down");
  });

  it("ignores slow or short drags", () => {
    expect(readFling(-150, 0, -200, 0)).toBeNull();
    expect(readFling(-20, 0, -2000, 0)).toBeNull();
  });
});

describe("gustLeaves", () => {
  it("blows leaves the way the finger moved", () => {
    const left = gustLeaves("left", 400, 800, 10, () => 0.5);
    for (const leaf of left) {
      expect(leaf.fromX).toBeGreaterThan(400);
      expect(leaf.toX).toBeLessThan(leaf.fromX);
    }
    const down = gustLeaves("down", 400, 800, 10, () => 0.5);
    for (const leaf of down) {
      expect(leaf.fromY).toBeLessThan(0);
      expect(leaf.toY).toBeGreaterThan(leaf.fromY);
    }
  });

  it("stops before the far side of the screen", () => {
    for (const r of [0, 0.5, 0.999]) {
      for (const leaf of gustLeaves("right", 400, 800, 5, () => r)) {
        expect(leaf.toX).toBeLessThan(400);
      }
      for (const leaf of gustLeaves("up", 400, 800, 5, () => r)) {
        expect(leaf.toY).toBeGreaterThan(0);
      }
    }
  });

  it("keeps every leaf inside the gust's time", () => {
    for (const leaf of gustLeaves("up", 400, 800, 50)) {
      expect(leaf.delay + leaf.duration).toBeLessThanOrEqual(gustMaxMs);
      expect(leaf.size).toBeGreaterThanOrEqual(14);
    }
  });
});
