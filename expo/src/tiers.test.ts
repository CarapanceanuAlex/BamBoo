import {
  addMonth,
  asPerk,
  boostPhase,
  BOOST_COOLDOWN_MS,
  BOOST_DURATION_MS,
  currentUsage,
  emptyUsage,
  formatCountdown,
  formatPrice,
  limits,
  nextMidnight,
  perkIds,
  perks,
  remaining,
  swipeLimit,
  tierHasPerk,
} from "./tiers";

const noon = new Date(2026, 11, 5, 12, 0, 0);

describe("limits", () => {
  it("matches the plan table", () => {
    expect(limits.free).toEqual({ likes: 50, superLikes: 1, undos: 1 });
    expect(limits.plus).toEqual({ likes: null, superLikes: 5, undos: null });
    expect(limits.premium).toEqual({
      likes: null,
      superLikes: null,
      undos: null,
    });
  });

  it("counts what is left and never goes below zero", () => {
    const usage = { ...emptyUsage(noon), likes: 49, superLikes: 3 };
    expect(remaining("free", usage, "likes")).toBe(1);
    expect(remaining("free", usage, "superLikes")).toBe(0);
    expect(remaining("plus", usage, "superLikes")).toBe(2);
    expect(remaining("plus", usage, "likes")).toBeNull();
    expect(remaining("premium", usage, "superLikes")).toBeNull();
  });
});

describe("perks", () => {
  it("gives each tier the perks at or below its level", () => {
    expect(tierHasPerk("free", "whoLikedYou")).toBe(false);
    expect(tierHasPerk("plus", "whoLikedYou")).toBe(true);
    expect(tierHasPerk("plus", "impostorRadar")).toBe(false);
    expect(tierHasPerk("premium", "goldSeal")).toBe(true);
  });

  it("unlocks super-likes and ads removal with Bamboo+, boost with Premium", () => {
    expect(perks.superLikes.unlockedBy).toBe("plus");
    expect(perks.noAds.unlockedBy).toBe("plus");
    expect(perks.boost.unlockedBy).toBe("premium");
  });

  it("spends a like only for likes, and a super-like only for super-likes", () => {
    expect(swipeLimit.like).toBe("likes");
    expect(swipeLimit.superlike).toBe("superLikes");
    expect(swipeLimit.pass).toBeUndefined();
  });

  it("lists a value for the unlocking tier of every perk", () => {
    for (const id of perkIds) {
      expect(perks[id].values[perks[id].unlockedBy]).toBeTruthy();
    }
  });

  it("accepts only known perks from route params", () => {
    expect(asPerk("boost")).toBe("boost");
    expect(asPerk("nope")).toBeUndefined();
    expect(asPerk(undefined)).toBeUndefined();
  });
});

describe("daily reset", () => {
  it("resets at the next local midnight", () => {
    const next = nextMidnight(noon);
    expect(next.getHours()).toBe(0);
    expect(next.getDate()).toBe(6);
    expect(emptyUsage(noon).resetsAt).toBe(next.toISOString());
  });

  it("keeps counters until midnight, then starts over", () => {
    const used = { ...emptyUsage(noon), likes: 7 };
    expect(currentUsage(used, new Date(2026, 11, 5, 23, 59))).toBe(used);
    const next = currentUsage(used, new Date(2026, 11, 6, 0, 0, 1));
    expect(next.likes).toBe(0);
    expect(new Date(next.resetsAt).getDate()).toBe(7);
  });
});

describe("boost", () => {
  const start = noon.getTime();
  const boost = {
    activeUntil: new Date(start + BOOST_DURATION_MS).toISOString(),
    availableAt: new Date(start + BOOST_COOLDOWN_MS).toISOString(),
  };

  it("is active, then cooling down for a week, then ready", () => {
    expect(boostPhase(boost, new Date(start + 60_000)).phase).toBe("active");
    const after = new Date(start + BOOST_DURATION_MS + 1);
    expect(boostPhase(boost, after).phase).toBe("cooldown");
    expect(boostPhase(boost, new Date(start + BOOST_COOLDOWN_MS)).phase).toBe(
      "ready",
    );
  });

  it("is ready when never used", () => {
    const fresh = { availableAt: noon.toISOString(), activeUntil: null };
    expect(boostPhase(fresh, noon)).toEqual({ phase: "ready", msLeft: 0 });
  });
});

describe("formatting", () => {
  it("formats countdowns", () => {
    expect(formatCountdown(29 * 60_000 + 5_000)).toBe("29:05");
    expect(formatCountdown(0)).toBe("00:00");
    expect(formatCountdown(2 * 3600_000 + 5 * 60_000)).toBe("2h 5m");
    expect(formatCountdown(6 * 86400_000 + 23 * 3600_000)).toBe("6d 23h");
  });

  it("formats prices", () => {
    expect(formatPrice("free")).toBe("Free");
    expect(formatPrice("plus")).toBe("€4.99/month");
    expect(formatPrice("premium")).toBe("€14.99/month");
  });

  it("renews one month later", () => {
    expect(addMonth(new Date(2026, 0, 15)).getMonth()).toBe(1);
  });

  it("clamps renewal to the last day of a shorter month", () => {
    const feb = addMonth(new Date(2027, 0, 31));
    expect([feb.getMonth(), feb.getDate()]).toEqual([1, 28]);
    const leap = addMonth(new Date(2028, 0, 31));
    expect([leap.getMonth(), leap.getDate()]).toEqual([1, 29]);
    const jan = addMonth(new Date(2026, 11, 31));
    expect([jan.getFullYear(), jan.getMonth(), jan.getDate()]).toEqual([
      2027, 0, 31,
    ]);
  });
});
