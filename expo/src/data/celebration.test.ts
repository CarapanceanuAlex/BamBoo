import { celebrationPhotos, couplePhoto, sadPhoto } from "./celebration";

describe("celebration photos", () => {
  it("has a stored giant panda photo for every page before the last", () => {
    // Welcome + up to 9 perks (Premium).
    expect(celebrationPhotos).toHaveLength(10);
    expect(new Set(celebrationPhotos.map((p) => p.id)).size).toBe(10);
  });

  it("ends on two pandas, with credit", () => {
    expect(couplePhoto.author).toBeTruthy();
    expect(couplePhoto.unsplashUrl).toContain("RPNJpDW5z_8");
  });

  it("ends switching down on one sad panda, with credit", () => {
    expect(sadPhoto.author).toBeTruthy();
    expect(sadPhoto.unsplashUrl).toContain("K22SK31G-QM");
  });
});
