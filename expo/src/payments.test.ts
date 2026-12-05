import {
  allowedReturnOrigins,
  isAllowedRedirect,
  isPendingFresh,
  isPaidTier,
  mapMollieStatus,
  mollieAmount,
  tierFromMetadata,
} from "./payments";

describe("payments", () => {
  it("only paid tiers can be bought", () => {
    expect(isPaidTier("plus")).toBe(true);
    expect(isPaidTier("premium")).toBe(true);
    expect(isPaidTier("free")).toBe(false);
    expect(isPaidTier("gold")).toBe(false);
  });

  it("takes the amount from the tier price", () => {
    expect(mollieAmount("plus")).toEqual({ currency: "EUR", value: "4.99" });
    expect(mollieAmount("premium")).toEqual({
      currency: "EUR",
      value: "14.99",
    });
  });

  it("maps Mollie statuses, unfinished ones to open", () => {
    expect(mapMollieStatus("paid")).toBe("paid");
    expect(mapMollieStatus("failed")).toBe("failed");
    expect(mapMollieStatus("canceled")).toBe("canceled");
    expect(mapMollieStatus("expired")).toBe("expired");
    expect(mapMollieStatus("open")).toBe("open");
    expect(mapMollieStatus("pending")).toBe("open");
    expect(mapMollieStatus("authorized")).toBe("open");
    expect(mapMollieStatus(undefined)).toBe("open");
  });

  it("reads the tier from object or string metadata", () => {
    expect(tierFromMetadata({ tier: "plus" })).toBe("plus");
    expect(tierFromMetadata('{"tier":"premium"}')).toBe("premium");
    expect(tierFromMetadata({ tier: "free" })).toBeNull();
    expect(tierFromMetadata("nope")).toBeNull();
    expect(tierFromMetadata(null)).toBeNull();
  });

  it("accepts only trusted redirect URLs", () => {
    const origin = "https://bamboo.example";
    const origins = allowedReturnOrigins(`${origin}/, `);
    expect(isAllowedRedirect("bamboo://paywall", origins)).toBe(true);
    expect(isAllowedRedirect("http://localhost:8081/paywall", origins)).toBe(
      true,
    );
    expect(isAllowedRedirect(`${origin}/paywall`, origins)).toBe(true);
    expect(isAllowedRedirect("http://192.168.1.5:8081/x", origins)).toBe(false);
    expect(isAllowedRedirect("https://evil.example/paywall", origins)).toBe(
      false,
    );
    expect(isAllowedRedirect("http://localhost:9999/x", origins)).toBe(false);
    expect(isAllowedRedirect("javascript:alert(1)", origins)).toBe(false);
    expect(isAllowedRedirect("not a url", origins)).toBe(false);
    expect(isAllowedRedirect(undefined, origins)).toBe(false);
  });

  it("lists the allowed origins", () => {
    expect(allowedReturnOrigins(undefined)).toEqual(["http://localhost:8081"]);
    expect(
      allowedReturnOrigins("https://a.example, ,https://b.example/"),
    ).toEqual([
      "http://localhost:8081",
      "https://a.example",
      "https://b.example",
    ]);
  });

  it("drops stored payments older than an hour", () => {
    expect(isPendingFresh(1000, 1000 + 59 * 60 * 1000)).toBe(true);
    expect(isPendingFresh(1000, 1000 + 61 * 60 * 1000)).toBe(false);
    expect(isPendingFresh(5000, 1000)).toBe(false);
  });
});
