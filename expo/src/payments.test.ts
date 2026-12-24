import { isFinal, summarizeChecks, type PaymentCheck } from "./payments";

const check = (
  status: "open" | "paid" | "failed" | "canceled" | "expired",
  product: Partial<{ tier: "plus" | "premium"; pack: "small" | "medium" }> = {},
): PaymentCheck => ({
  status,
  tier: product.tier ?? null,
  pack: product.pack ?? null,
});

describe("payments", () => {
  it("keeps only payments without a final answer", () => {
    expect(isFinal(check("open"))).toBe(false);
    expect(isFinal({ status: "error", message: "Offline" })).toBe(false);
    expect(isFinal(check("paid"))).toBe(true);
    expect(isFinal(check("expired"))).toBe(true);
    expect(isFinal({ status: "unknown" })).toBe(true);
  });

  it("adds up every pack that was paid", () => {
    expect(
      summarizeChecks([
        check("paid", { pack: "small" }),
        check("canceled", { pack: "small" }),
        check("paid", { pack: "medium" }),
      ]),
    ).toEqual({
      coins: 260,
      tier: null,
      awaiting: false,
      notice: "+260 coins added. Thank you!",
    });
  });

  it("reports a paid plan and what still waits", () => {
    const round = summarizeChecks([
      check("paid", { tier: "plus" }),
      { status: "error", message: "Offline." },
    ]);
    expect(round).toMatchObject({ tier: "plus", awaiting: true });
    expect(round.notice).toContain("payment received");
    expect(round.notice).toContain("Offline.");
  });

  it("says how an unpaid checkout ended, and nothing for no checkouts", () => {
    expect(summarizeChecks([check("canceled")]).notice).toBe(
      "Payment canceled. You were not charged.",
    );
    expect(summarizeChecks([]).notice).toBe("");
  });

  it("does not hide a payment for an unknown product", () => {
    expect(summarizeChecks([check("paid")]).notice).toContain("support");
  });
});
