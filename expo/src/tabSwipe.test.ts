import {
  dragPosition,
  neighbourIndex,
  pointInRects,
  releaseTarget,
} from "./tabSwipe";

describe("neighbourIndex", () => {
  it("returns the next tab and null past the ends", () => {
    expect(neighbourIndex(1, 1, 5)).toBe(2);
    expect(neighbourIndex(1, -1, 5)).toBe(0);
    expect(neighbourIndex(0, -1, 5)).toBeNull();
    expect(neighbourIndex(4, 1, 5)).toBeNull();
  });
});

describe("dragPosition", () => {
  it("follows the finger: dragging left moves toward the next tab", () => {
    expect(dragPosition(1, -100, 400, 5)).toBeCloseTo(1.25);
    expect(dragPosition(1, 100, 400, 5)).toBeCloseTo(0.75);
  });
  it("never moves more than one tab", () => {
    expect(dragPosition(2, -9000, 400, 5)).toBe(3);
    expect(dragPosition(2, 9000, 400, 5)).toBe(1);
  });
  it("resists past the first and last tab", () => {
    expect(dragPosition(0, 100, 400, 5)).toBeCloseTo(-0.075);
    expect(dragPosition(4, -100, 400, 5)).toBeCloseTo(4.075);
    expect(dragPosition(0, 9000, 400, 5)).toBeCloseTo(-0.3);
  });
});

describe("releaseTarget", () => {
  it("switches past a third of the width", () => {
    expect(releaseTarget(1, -140, 0, 400, 5)).toBe(2);
    expect(releaseTarget(1, 140, 0, 400, 5)).toBe(0);
  });
  it("springs back on a short, slow drag", () => {
    expect(releaseTarget(1, -100, 100, 400, 5)).toBe(1);
  });
  it("switches on a flick in the dragged direction", () => {
    expect(releaseTarget(1, -60, -900, 400, 5)).toBe(2);
    expect(releaseTarget(1, -60, 900, 400, 5)).toBe(1);
  });
  it("stays put at the ends", () => {
    expect(releaseTarget(0, 300, 0, 400, 5)).toBe(0);
    expect(releaseTarget(4, -300, -900, 400, 5)).toBe(4);
  });
});

describe("pointInRects", () => {
  const rects = [10, 10, 100, 50, 200, 300, 40, 40];
  it("hits inside any rect", () => {
    expect(pointInRects(rects, 50, 30)).toBe(true);
    expect(pointInRects(rects, 220, 320)).toBe(true);
  });
  it("misses outside and for no rects", () => {
    expect(pointInRects(rects, 150, 30)).toBe(false);
    expect(pointInRects([], 1, 1)).toBe(false);
  });
});
