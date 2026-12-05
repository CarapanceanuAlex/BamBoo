import { deckWithAds } from "./deckAds";
import type { Panda } from "./types";

const make = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${i}` }) as Panda);
const kinds = (items: ReturnType<typeof deckWithAds>) =>
  items.map((i) => i.kind[0]).join("");

describe("deckWithAds", () => {
  it("puts an ad after every 5 pandas", () => {
    expect(kinds(deckWithAds(make(12), { enabled: true }))).toBe(
      "pppppappppp" + "a" + "pp",
    );
  });

  it("adds nothing when ads are off", () => {
    const items = deckWithAds(make(12), { enabled: false });
    expect(items).toHaveLength(12);
    expect(items.every((i) => i.kind === "panda")).toBe(true);
  });

  it("never ends on an ad", () => {
    expect(kinds(deckWithAds(make(5), { enabled: true }))).toBe("ppppp");
  });

  it("alternates plan and shop ads with unique keys", () => {
    const ads = deckWithAds(make(30), { enabled: true }).flatMap((i) =>
      i.kind === "ad" ? [i] : [],
    );
    expect(ads.map((a) => a.ad.kind)).toEqual([
      "plan",
      "shop",
      "plan",
      "shop",
      "plan",
    ]);
    expect(new Set(ads.map((a) => a.key)).size).toBe(ads.length);
    expect(ads[0].ad).toEqual({ kind: "plan", tier: "premium" });
    expect(ads[2].ad).toEqual({ kind: "plan", tier: "plus" });
  });

  it("keeps slots and keys after swipes", () => {
    const pandas = make(14);
    const full = deckWithAds(pandas, { enabled: true });
    // Swipe the first 3 pandas: the same cards keep the same keys.
    const after = deckWithAds(pandas.slice(3), { enabled: true, consumed: 3 });
    expect(after.map((i) => i.key)).toEqual(full.slice(3).map((i) => i.key));
    // Swipe through the ad too (6 consumed).
    const past = deckWithAds(pandas.slice(5), { enabled: true, consumed: 6 });
    expect(past.map((i) => i.key)).toEqual(full.slice(6).map((i) => i.key));
  });
});
