import {
  coinPacks,
  isFluteActive,
  formatPackPrice,
  monthlyBonus,
  packById,
} from "./shop";

describe("shop", () => {
  it("looks packs up by id with the agreed amounts", () => {
    expect(packById("small")).toMatchObject({ coins: 60, price: 1.99 });
    expect(packById("medium").tag).toBe("Popular");
    expect(packById("large")).toMatchObject({ coins: 500, price: 9.99 });
    expect(formatPackPrice(packById("medium"))).toBe("€4.99");
  });

  it("tags the middle pack Popular and the biggest Best value", () => {
    expect(coinPacks.map((p) => p.tag)).toEqual([
      undefined,
      "Popular",
      "Best value",
    ]);
    const rate = coinPacks.map((p) => p.coins / p.price);
    expect(rate[2]).toBeGreaterThan(rate[1]);
    expect(rate[1]).toBeGreaterThan(rate[0]);
  });

  it("knows when a flute is playing", () => {
    const now = new Date(2026, 11, 5, 12);
    expect(isFluteActive(null, now)).toBe(false);
    expect(isFluteActive(new Date(2026, 11, 5, 13).toISOString(), now)).toBe(
      true,
    );
    expect(isFluteActive(new Date(2026, 11, 5, 11).toISOString(), now)).toBe(
      false,
    );
  });

  it("pays no monthly bamboo on Free", () => {
    expect(monthlyBonus).toEqual({ free: 0, plus: 50, premium: 150 });
  });
});
