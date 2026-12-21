import { isPendingFresh, isPaidTier } from "./payments";

describe("payments", () => {
  it("only paid tiers can be bought", () => {
    expect(isPaidTier("plus")).toBe(true);
    expect(isPaidTier("premium")).toBe(true);
    expect(isPaidTier("free")).toBe(false);
    expect(isPaidTier("gold")).toBe(false);
  });

  it("drops stored payments older than an hour", () => {
    expect(isPendingFresh(1000, 1000 + 59 * 60 * 1000)).toBe(true);
    expect(isPendingFresh(1000, 1000 + 61 * 60 * 1000)).toBe(false);
    expect(isPendingFresh(5000, 1000)).toBe(false);
  });
});
