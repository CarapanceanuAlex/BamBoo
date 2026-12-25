import {
  coverSize,
  isDoubleTap,
  isPageActive,
  pageIndex,
  pageAfterChange,
} from "./moodReels";

describe("pageIndex", () => {
  it("rounds to the nearest page", () => {
    expect(pageIndex(0, 600, 5)).toBe(0);
    expect(pageIndex(290, 600, 5)).toBe(0);
    expect(pageIndex(310, 600, 5)).toBe(1);
    expect(pageIndex(1200, 600, 5)).toBe(2);
  });
  it("stays inside the list", () => {
    expect(pageIndex(-80, 600, 5)).toBe(0);
    expect(pageIndex(9999, 600, 5)).toBe(4);
  });
  it("is 0 without a height or posts", () => {
    expect(pageIndex(500, 0, 5)).toBe(0);
    expect(pageIndex(500, 600, 0)).toBe(0);
  });
});

describe("isDoubleTap", () => {
  it("needs a quick second tap", () => {
    expect(isDoubleTap(0, 1000)).toBe(false);
    expect(isDoubleTap(1000, 1200)).toBe(true);
    expect(isDoubleTap(1000, 1400)).toBe(false);
  });
});

describe("isPageActive", () => {
  it("is the current page of the focused tab only", () => {
    expect(isPageActive(2, 2, true)).toBe(true);
    expect(isPageActive(1, 2, true)).toBe(false);
    expect(isPageActive(2, 2, false)).toBe(false);
  });
});

describe("coverSize", () => {
  it("fills a tall page by cropping the sides", () => {
    const box = coverSize(400, 800);
    expect(box.height).toBe(800);
    expect(box.width).toBeCloseTo(800 * (16 / 9));
  });
  it("fills a wide page by cropping the top and bottom", () => {
    const box = coverSize(1600, 400);
    expect(box.width).toBe(1600);
    expect(box.height).toBeCloseTo(900);
  });
  it("keeps the aspect ratio and never undercuts the page", () => {
    for (const [w, h] of [
      [448, 700],
      [300, 300],
      [1000, 562.5],
    ]) {
      const box = coverSize(w, h);
      expect(box.width).toBeGreaterThanOrEqual(w);
      expect(box.height).toBeGreaterThanOrEqual(h);
      expect(box.width / box.height).toBeCloseTo(16 / 9);
    }
  });
});

describe("pageAfterChange", () => {
  it("follows the post in view", () => {
    expect(pageAfterChange(["a", "b", "c"], ["new", "a", "b", "c"], 2)).toBe(3);
    expect(pageAfterChange(["a", "b", "c"], ["c"], 2)).toBe(0);
    expect(pageAfterChange(["a", "b"], ["a", "b"], 1)).toBe(1);
  });

  it("stays near a post that is gone", () => {
    expect(pageAfterChange(["a", "b", "c"], ["a", "c"], 1)).toBe(1);
    expect(pageAfterChange(["a", "b", "c"], ["b"], 2)).toBe(0);
    expect(pageAfterChange(["a"], [], 0)).toBe(0);
    expect(pageAfterChange([], ["a"], 0)).toBe(0);
  });
});
