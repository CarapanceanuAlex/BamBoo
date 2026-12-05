// Pure helpers shared by the payment routes (src/app/api/payments*) and the paywall.
import { isPackId, packById } from "./shop";
import { CURRENCY, tierIds, tiers } from "./tiers";
import type { PackId, TierId } from "./types";

export { isPackId };

export type PaymentStatus = "open" | "paid" | "failed" | "canceled" | "expired";

export type PaidTier = Exclude<TierId, "free">;

export const isPaidTier = (value: unknown): value is PaidTier =>
  tierIds.some((id) => id === value && id !== "free");

// Mollie wants the amount as a string with two decimals; the price always comes from tiers.ts.
export const mollieAmount = (tier: PaidTier) => ({
  currency: CURRENCY,
  value: tiers[tier].priceMonthly.toFixed(2),
});

// Same for a bamboo pack: the price always comes from shop.ts.
export const mollieAmountForPack = (pack: PackId) => ({
  currency: CURRENCY,
  value: packById(pack).price.toFixed(2),
});

// Mollie also has "pending" and "authorized"; neither is final, so they read as still open.
export function mapMollieStatus(status: unknown): PaymentStatus {
  switch (status) {
    case "paid":
    case "failed":
    case "canceled":
    case "expired":
      return status;
    default:
      return "open";
  }
}

// Mollie hands metadata back as it was sent, or as a JSON string.
function parseMetadata(
  metadata: unknown,
): { tier?: unknown; pack?: unknown } | null {
  let data = metadata;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  return data as { tier?: unknown; pack?: unknown } | null;
}

export function tierFromMetadata(metadata: unknown): TierId | null {
  const tier = parseMetadata(metadata)?.tier;
  return isPaidTier(tier) ? tier : null;
}

export function packFromMetadata(metadata: unknown): PackId | null {
  const pack = parseMetadata(metadata)?.pack;
  return isPackId(pack) ? pack : null;
}

// The Expo web dev server plus PAYMENT_RETURN_ORIGINS (comma-separated, server-only); never the Host header, which a client controls.
export function allowedReturnOrigins(env: string | undefined): string[] {
  return [
    "http://localhost:8081",
    ...(env ?? "")
      .split(",")
      .map((origin) => origin.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  ];
}

// Only the app's own scheme or an explicitly allowed web origin may receive the customer.
export function isAllowedRedirect(url: unknown, origins: string[]) {
  if (typeof url !== "string") return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol === "bamboo:") return true;
  return (
    (parsed.protocol === "http:" || parsed.protocol === "https:") &&
    origins.includes(parsed.origin)
  );
}

// A stored web payment id only counts for an hour; older ones are abandoned checkouts.
export const PENDING_MAX_AGE_MS = 60 * 60 * 1000;
export const isPendingFresh = (savedAt: number, now: number) =>
  now - savedAt >= 0 && now - savedAt <= PENDING_MAX_AGE_MS;
