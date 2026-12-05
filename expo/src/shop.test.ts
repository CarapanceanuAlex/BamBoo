import { isPackId, mollieAmountForPack, packFromMetadata } from "./payments";
import {
  coinPacks,
  exchangeById,
  exchangeItems,
  isExchangeItemId,
  isFluteActive,
  formatPackPrice,
  isShopItemId,
  itemById,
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

  it("only knows its own pack and item ids", () => {
    for (const pack of coinPacks) expect(isPackId(pack.id)).toBe(true);
    expect(isPackId("huge")).toBe(false);
    expect(isPackId(undefined)).toBe(false);
    expect(isShopItemId("undo1")).toBe(true);
    expect(isShopItemId("undo9")).toBe(false);
    expect(itemById("superLike3")).toMatchObject({ quantity: 3, cost: 40 });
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

  it("prices the exchange in coins, with a better rate for the big bundle", () => {
    expect(exchangeById("lantern")).toMatchObject({
      kind: "lantern",
      cost: 30,
    });
    expect(exchangeById("flute")).toMatchObject({ kind: "flute", cost: 60 });
    expect(isExchangeItemId("bamboo50")).toBe(true);
    expect(isExchangeItemId("bamboo9")).toBe(false);
    const [small, big] = exchangeItems.filter((i) => i.kind === "bamboo");
    expect(big.quantity / big.cost).toBeGreaterThan(
      small.quantity / small.cost,
    );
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

  it("takes the Mollie amount from the pack table", () => {
    expect(mollieAmountForPack("large")).toEqual({
      currency: "EUR",
      value: "9.99",
    });
  });

  it("reads the pack from payment metadata, as an object or JSON", () => {
    expect(packFromMetadata({ pack: "small" })).toBe("small");
    expect(packFromMetadata('{"pack":"large"}')).toBe("large");
    expect(packFromMetadata({ pack: "nope" })).toBeNull();
    expect(packFromMetadata({ tier: "plus" })).toBeNull();
    expect(packFromMetadata("not json")).toBeNull();
  });

  it("pays no monthly bamboo on Free", () => {
    expect(monthlyBonus).toEqual({ free: 0, plus: 50, premium: 150 });
  });
});
