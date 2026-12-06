import { downgradeTween, tweenValue, upgradeTween } from "./perkValue";

describe("upgradeTween", () => {
  it("counts between two numbers", () => {
    const t = upgradeTween("1 per day", "5 per day")!;
    expect([t.from, t.to, t.render(3), t.final]).toEqual([
      1,
      5,
      "3 per day",
      "5 per day",
    ]);
  });
  it("races up, then shows Unlimited", () => {
    const t = upgradeTween("50 per day", "Unlimited")!;
    expect([t.from, t.to, t.render(120), t.final]).toEqual([
      50,
      200,
      "120 per day",
      "Unlimited",
    ]);
  });
  it("has nothing to count for a new perk", () => {
    expect(upgradeTween(null, "Included")).toBeNull();
  });
});

describe("downgradeTween", () => {
  it("counts down to the Free number", () => {
    const t = downgradeTween("5 per day", "1 per day")!;
    expect([t.from, t.to, t.render(3), t.final]).toEqual([
      5,
      1,
      "Back to 3 per day",
      "Back to 1 per day",
    ]);
  });
  it("starts above the Free number for Unlimited", () => {
    const t = downgradeTween("Unlimited", "50 per day")!;
    expect([t.from, t.to]).toEqual([150, 50]);
  });
  it("has nothing to count for a perk Free lacks", () => {
    expect(downgradeTween("Included", null)).toBeNull();
  });
});

describe("tweenValue", () => {
  it("starts at from and ends exactly on to", () => {
    expect(tweenValue(150, 50, 0, 20)).toBe(150);
    expect(tweenValue(150, 50, 20, 20)).toBe(50);
    expect(tweenValue(1, 5, 25, 20)).toBe(5);
  });
});
