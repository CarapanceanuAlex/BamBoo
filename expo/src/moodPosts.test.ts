import { isOwnPost, paywallFields, paywallLabel } from "./moodPosts";

describe("paywallFields", () => {
  it("sends nothing for a free post", () => {
    expect(paywallFields({ paywalled: false, coinPrice: 15 })).toEqual({});
  });
  it("sends a price and/or a plan when paywalled", () => {
    expect(paywallFields({ paywalled: true, coinPrice: 30 })).toEqual({
      coinPrice: 30,
    });
    expect(paywallFields({ paywalled: true, requiredTier: "premium" })).toEqual(
      { requiredTier: "premium" },
    );
  });
});

describe("own posts", () => {
  it("are those made by me", () => {
    expect(isOwnPost({ pandaId: "me" })).toBe(true);
    expect(isOwnPost({ pandaId: "p1" })).toBe(false);
  });
  it("label their paywall", () => {
    expect(paywallLabel({})).toBeNull();
    expect(paywallLabel({ coinPrice: 15 })).toBe("Paywalled · 15 coins");
    expect(paywallLabel({ requiredTier: "plus" })).toBe("Paywalled · Bamboo+");
    expect(paywallLabel({ requiredTier: "premium", coinPrice: 30 })).toBe(
      "Paywalled · Bamboo Premium or 30 coins",
    );
  });
});
