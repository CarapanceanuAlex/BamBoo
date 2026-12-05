import { pandas } from "./index";

describe("mock pandas", () => {
  it("has unique ids", () => {
    expect(new Set(pandas.map((p) => p.id)).size).toBe(pandas.length);
  });

  it.each(pandas.filter((p) => p.species === "red").map((p) => [p.id, p]))(
    "red panda %s has a photo",
    (_id, panda) => {
      expect(panda.photos.length).toBeGreaterThanOrEqual(1);
    },
  );

  it("credits every Unsplash photo", () => {
    for (const photo of pandas.flatMap((p) => p.photos)) {
      if (photo.source === "user") continue;
      expect(photo.author).toBeTruthy();
      expect(photo.authorUrl).toBeTruthy();
      expect(photo.unsplashUrl).toBeTruthy();
    }
  });

  it("writes every location as 'City, Country'", () => {
    for (const p of pandas) {
      expect(p.location).toMatch(/^[^,]+, [^,]+$/);
    }
  });

  it("has both Bamboo+ and Premium members", () => {
    expect(pandas.some((p) => p.tier === "plus")).toBe(true);
    expect(pandas.some((p) => p.tier === "premium")).toBe(true);
  });
});
