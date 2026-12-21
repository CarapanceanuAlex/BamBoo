import { giftAmount, giftLabel } from "./gifts";

describe("gifts", () => {
  it("counts in the right plural", () => {
    expect(giftAmount({ kind: "flute", count: 2 })).toBe("2 flutes");
    expect(giftAmount({ kind: "bamboo", count: 3 })).toBe("3 bamboo");
  });
  it("labels a tile", () => {
    expect(giftLabel("lantern")).toBe("Lantern");
  });
});
