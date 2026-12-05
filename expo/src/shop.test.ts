import { isPackId, mollieAmountForPack, packFromMetadata } from "./payments";
import {
  bambooPacks,
  formatPackPrice,
  isShopItemId,
  itemById,
  monthlyBonus,
  packById,
} from "./shop";

describe("shop", () => {
  it("looks packs up by id with the agreed amounts", () => {
    expect(packById("small")).toMatchObject({ bamboo: 50, price: 1.99 });
    expect(packById("medium").tag).toBe("Popular");
    expect(packById("large")).toMatchObject({ bamboo: 400, price: 9.99 });
    expect(formatPackPrice(packById("medium"))).toBe("€4.99");
  });

  it("only knows its own pack and item ids", () => {
    for (const pack of bambooPacks) expect(isPackId(pack.id)).toBe(true);
    expect(isPackId("huge")).toBe(false);
    expect(isPackId(undefined)).toBe(false);
    expect(isShopItemId("undo1")).toBe(true);
    expect(isShopItemId("undo9")).toBe(false);
    expect(itemById("superLike3")).toMatchObject({ quantity: 3, cost: 40 });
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
