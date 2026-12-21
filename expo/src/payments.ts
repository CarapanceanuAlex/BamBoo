// Pure helpers shared by the payment routes (src/app/api/payments*) and the paywall.
import { isPackId } from "./shop";
import { tierIds } from "./tiers";
import type { TierId } from "./types";

export { isPackId };

export type PaymentStatus = "open" | "paid" | "failed" | "canceled" | "expired";

export type PaidTier = Exclude<TierId, "free">;

export const isPaidTier = (value: unknown): value is PaidTier =>
  tierIds.some((id) => id === value && id !== "free");

// A stored web payment id only counts for an hour; older ones are abandoned checkouts.
export const PENDING_MAX_AGE_MS = 60 * 60 * 1000;
export const isPendingFresh = (savedAt: number, now: number) =>
  now - savedAt >= 0 && now - savedAt <= PENDING_MAX_AGE_MS;
