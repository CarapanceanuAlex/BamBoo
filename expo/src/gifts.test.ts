import { giftAmount, giftLabel, giftNote } from "./gifts";

describe("gifts", () => {
  it("tells the model about the gift", () => {
    expect(giftNote({ kind: "lantern", count: 1 })).toBe(
      "[they sent you a gift: 1 lantern]",
    );
  });
  it("counts in the right plural", () => {
    expect(giftAmount({ kind: "flute", count: 2 })).toBe("2 flutes");
    expect(giftAmount({ kind: "bamboo", count: 3 })).toBe("3 bamboo");
  });
  it("labels a tile", () => {
    expect(giftLabel("lantern")).toBe("Lantern");
  });
});
