import { burstMaxMs, risingPieces } from "./currencyBurst";

describe("risingPieces", () => {
  it("rises from below the bottom to above the top", () => {
    for (const piece of risingPieces(400, 800, 30)) {
      expect(piece.fromY).toBeGreaterThanOrEqual(800);
      expect(piece.toY).toBeLessThan(0);
      expect(piece.x).toBeGreaterThanOrEqual(0);
      expect(piece.x + piece.size).toBeLessThanOrEqual(400);
    }
  });

  it("finishes inside the burst's time", () => {
    for (const piece of risingPieces(400, 800, 50)) {
      expect(piece.delay + piece.duration).toBeLessThanOrEqual(burstMaxMs);
    }
  });
});
