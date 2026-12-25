// Pure payment rules shared by the payment store, the paywall and the Shop.
import { packById } from "./shop";
import { tiers } from "./tiers";
import type { PackId, TierId } from "./types";

export type PaymentStatus = "open" | "paid" | "failed" | "canceled" | "expired";

// Plans and coin packs are tracked apart: each has its own screen.
export type PaymentKind = "plan" | "pack";

// What one lookup said. `error`: it failed, so the payment is still unknown; `unknown`: the backend does not have it.
export type PaymentCheck =
  | { status: PaymentStatus; tier: TierId | null; pack: PackId | null }
  | { status: "unknown" }
  | { status: "error"; message: string };

export type PaymentRound = {
  // Coins or a plan this round credited.
  coins: number;
  tier: TierId | null;
  // Some payment has no final answer yet; the screen offers "Check again".
  awaiting: boolean;
  notice: string;
};

const endedNotice: Record<
  "failed" | "canceled" | "expired" | "unknown",
  string
> = {
  failed: "The payment failed. Please try again.",
  canceled: "Payment canceled. You were not charged.",
  expired: "The payment expired. Please try again.",
  unknown: "This payment could not be found. Please try again.",
};

// Open and failed lookups are asked again later; everything else is final.
export const isFinal = (check: PaymentCheck) =>
  check.status !== "open" && check.status !== "error";

// One notice for a round of lookups: money that arrived first, then what still waits, then what ended unpaid.
export function summarizeChecks(checks: PaymentCheck[]): PaymentRound {
  let coins = 0;
  let tier: TierId | null = null;
  let unknownProduct = false;
  let waiting = "";
  let ended = "";
  for (const check of checks) {
    switch (check.status) {
      case "paid":
        if (check.pack) coins += packById(check.pack).coins;
        else if (check.tier) tier = check.tier;
        else unknownProduct = true;
        break;
      case "open":
        waiting ||= "Payment pending — we'll check again.";
        break;
      case "error":
        waiting = check.message;
        break;
      default:
        ended = endedNotice[check.status];
    }
  }
  const credited = [
    coins ? `+${coins} coins added. Thank you!` : "",
    tier ? `${tiers[tier].name} payment received. Thank you!` : "",
    unknownProduct
      ? "Payment received but the product is unknown. Contact support."
      : "",
  ].filter(Boolean);
  return {
    coins,
    tier,
    awaiting: waiting !== "",
    notice: [...credited, waiting].filter(Boolean).join(" ") || ended,
  };
}
