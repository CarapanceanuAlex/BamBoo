import {
  expandedHeight,
  followDrag,
  growOnScroll,
  settleDrag,
} from "./sheetGrowth";

describe("expandedHeight", () => {
  it("is 92% of the screen", () => {
    expect(expandedHeight(1000, 20, 620)).toBe(920);
  });
  it("keeps the status bar clear", () => {
    expect(expandedHeight(1000, 120, 620)).toBe(872);
  });
  it("is never below the base height", () => {
    expect(expandedHeight(500, 0, 480)).toBe(480);
  });
});

describe("growOnScroll", () => {
  it("gives the scroll to the sheet while it has room", () => {
    expect(growOnScroll(0, 100, 300)).toEqual({ extra: 100, leftover: 0 });
  });
  it("passes what is left to the list", () => {
    expect(growOnScroll(250, 100, 300)).toEqual({ extra: 300, leftover: 50 });
  });
  it("ignores an upward scroll", () => {
    expect(growOnScroll(100, -20, 300)).toEqual({ extra: 100, leftover: 0 });
  });
  it("leaves everything to the list once expanded", () => {
    expect(growOnScroll(300, 40, 300)).toEqual({ extra: 300, leftover: 40 });
  });
});

describe("followDrag", () => {
  it("grows when dragged up, clamped", () => {
    expect(followDrag(0, -100, 300)).toEqual({ extra: 100, pull: 0 });
    expect(followDrag(0, -500, 300)).toEqual({ extra: 300, pull: 0 });
  });
  it("shrinks first, then pulls below the base height", () => {
    expect(followDrag(300, 100, 300)).toEqual({ extra: 200, pull: 0 });
    expect(followDrag(300, 350, 300)).toEqual({ extra: 0, pull: 50 });
  });
});

describe("settleDrag", () => {
  const base = { base: 600, max: 300, velocityY: 0 };
  it("expands past halfway, else returns to the base height", () => {
    expect(settleDrag({ ...base, startExtra: 0, translationY: -200 })).toEqual({
      kind: "snap",
      extra: 300,
    });
    expect(settleDrag({ ...base, startExtra: 0, translationY: -100 })).toEqual({
      kind: "snap",
      extra: 0,
    });
  });
  it("a fast flick up expands", () => {
    expect(
      settleDrag({
        ...base,
        startExtra: 0,
        translationY: -30,
        velocityY: -1500,
      }),
    ).toEqual({ kind: "snap", extra: 300 });
  });
  it("from expanded, a drag down stops at the base height, however far or fast", () => {
    for (const [translationY, velocityY] of [
      [200, 0],
      [600, 0],
      [100, 1500],
    ]) {
      expect(
        settleDrag({ ...base, startExtra: 300, translationY, velocityY }),
      ).toEqual({ kind: "snap", extra: 0 });
    }
  });
  it("from the base height, a further or a fast drag down closes", () => {
    expect(settleDrag({ ...base, startExtra: 0, translationY: 200 })).toEqual({
      kind: "close",
    });
    expect(
      settleDrag({ ...base, startExtra: 0, translationY: 40, velocityY: 1500 }),
    ).toEqual({ kind: "close" });
  });
});
