import {
  coinUnlockError,
  CREATOR_SHARE_PERCENT,
  creatorShare,
  isOwnPost,
  isPostLocked,
  newPostError,
  paywallFields,
  paywallLabel,
} from "./moodPosts";

describe("isPostLocked", () => {
  it("never locks a free post", () => {
    expect(isPostLocked({}, "free", false)).toBe(false);
  });
  it("locks a tier post for a lower plan", () => {
    expect(isPostLocked({ requiredTier: "plus" }, "free", false)).toBe(true);
    expect(isPostLocked({ requiredTier: "premium" }, "plus", false)).toBe(true);
  });
  it("opens it for a plan that meets the tier", () => {
    expect(isPostLocked({ requiredTier: "plus" }, "plus", false)).toBe(false);
    expect(isPostLocked({ requiredTier: "plus" }, "premium", false)).toBe(
      false,
    );
  });
  it("locks a coin-only post until it is bought", () => {
    expect(isPostLocked({ coinPrice: 20 }, "premium", false)).toBe(true);
    expect(isPostLocked({ coinPrice: 20 }, "free", true)).toBe(false);
  });
  it("opens a tier and coin post by either way", () => {
    const post = { requiredTier: "premium", coinPrice: 50 } as const;
    expect(isPostLocked(post, "free", false)).toBe(true);
    expect(isPostLocked(post, "free", true)).toBe(false);
    expect(isPostLocked(post, "premium", false)).toBe(false);
  });
});

describe("coinUnlockError", () => {
  it("rejects a post without a coin price", () => {
    expect(coinUnlockError({ requiredTier: "plus" }, 999)).toMatch(/cannot/);
  });
  it("rejects when short and accepts enough", () => {
    expect(coinUnlockError({ coinPrice: 20 }, 19)).toBe("Not enough coins.");
    expect(coinUnlockError({ coinPrice: 20 }, 20)).toBeNull();
  });
});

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

describe("newPostError", () => {
  const ok = { hasPhoto: true, caption: "hi" };
  it("needs a photo", () => {
    expect(newPostError({ ...ok, hasPhoto: false })).toBe("Add a photo.");
  });
  it("accepts a free post, even without a caption", () => {
    expect(newPostError({ ...ok, caption: "" })).toBeNull();
  });
  it("caps the caption", () => {
    expect(newPostError({ ...ok, caption: "x".repeat(301) })).toMatch(/300/);
  });
  it("checks the price and the plan", () => {
    expect(newPostError({ ...ok, coinPrice: 15 })).toBeNull();
    expect(newPostError({ ...ok, coinPrice: 2 })).toMatch(/5 to 100/);
    expect(newPostError({ ...ok, coinPrice: 12.5 })).toMatch(/5 to 100/);
    expect(newPostError({ ...ok, requiredTier: "plus" })).toBeNull();
    expect(newPostError({ ...ok, requiredTier: "free" })).toMatch(/plan/);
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

describe("creatorShare", () => {
  it("keeps 80% of the price, rounded down", () => {
    expect(CREATOR_SHARE_PERCENT).toBe(80);
    expect(creatorShare(15)).toBe(12);
    expect(creatorShare(10)).toBe(8);
    expect(creatorShare(1)).toBe(0);
  });
});
