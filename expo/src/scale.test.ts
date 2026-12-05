import { defaultScale, isScaleValue, scaleSteps, scaled } from "./scale";

describe("scale", () => {
  it("has four steps and a default of 1", () => {
    expect(scaleSteps.map((s) => s.value)).toEqual([0.875, 1, 1.125, 1.25]);
    expect(defaultScale).toBe(0.875);
  });

  it("accepts only known steps", () => {
    expect(isScaleValue(1.125)).toBe(true);
    expect(isScaleValue(2)).toBe(false);
    expect(isScaleValue("1")).toBe(false);
  });

  it("scales to whole pixels", () => {
    expect(scaled(26, 1)).toBe(26);
    expect(scaled(26, 1.25)).toBe(33);
    expect(scaled(44, 0.875)).toBe(39);
  });
});
