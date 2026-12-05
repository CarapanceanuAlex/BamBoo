import { arcPoint, bundleCount, countUpValue, spreadFor } from "./bambooFlight";

describe("arcPoint", () => {
  const a = { x: 10, y: 200 };
  const b = { x: 300, y: 20 };
  it("starts at a and ends at b", () => {
    expect(arcPoint(a, b, 0, 80, 30)).toEqual(a);
    expect(arcPoint(a, b, 1, 80, 30)).toEqual(b);
  });
  it("bows above the straight line", () => {
    const mid = arcPoint(a, b, 0.5, 80, 0);
    expect(mid.y).toBeLessThan((a.y + b.y) / 2);
  });
});

describe("countUpValue", () => {
  it("counts from old to new and settles on the target", () => {
    expect(countUpValue(25, 30, 0, 8)).toBe(25);
    expect(countUpValue(25, 30, 4, 8)).toBe(28);
    expect(countUpValue(25, 30, 8, 8)).toBe(30);
  });
  it("never overshoots and handles no bundles", () => {
    expect(countUpValue(25, 30, 20, 8)).toBe(30);
    expect(countUpValue(25, 30, 1, 0)).toBe(30);
  });
});

describe("spreadFor", () => {
  it("spans -1 to 1", () => {
    expect(spreadFor(0, 8)).toBe(-1);
    expect(spreadFor(7, 8)).toBe(1);
    expect(spreadFor(0, 1)).toBe(0);
  });
});

describe("bundleCount", () => {
  it("is 8 for the daily claim and capped at 16", () => {
    expect(bundleCount(5)).toBe(8);
    expect(bundleCount(400)).toBe(15);
    expect(bundleCount(100000)).toBe(16);
  });
});
