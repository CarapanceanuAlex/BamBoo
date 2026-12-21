import { tiers } from "./tiers";
import type { MoodPost, PaidTier } from "./types";

type Gate = Pick<MoodPost, "requiredTier" | "coinPrice">;

export const MAX_COMMENT_LENGTH = 300;

export const MAX_CAPTION_LENGTH = 300;
// Coin prices a creator can pick for a paywalled post.
export const COIN_PRICE_PRESETS = [5, 15, 30, 50, 100] as const;
export const MIN_COIN_PRICE = COIN_PRICE_PRESETS[0];
export const MAX_COIN_PRICE = COIN_PRICE_PRESETS[COIN_PRICE_PRESETS.length - 1];

// The price a paywalled post starts at.
export const DEFAULT_COIN_PRICE = COIN_PRICE_PRESETS[1];

// The lock fields to send: nothing unless paywalled; a price and/or a plan.
export function paywallFields(input: {
  paywalled: boolean;
  coinPrice?: number;
  requiredTier?: PaidTier;
}): Gate {
  if (!input.paywalled) return {};
  return {
    ...(input.coinPrice !== undefined ? { coinPrice: input.coinPrice } : {}),
    ...(input.requiredTier ? { requiredTier: input.requiredTier } : {}),
  };
}

// The id the api gives the user as the author of their own posts and comments.
export const OWN_ID = "me";
export const isOwnAuthor = (id: string) => id === OWN_ID;
export const isOwnPost = (post: Pick<MoodPost, "pandaId">) =>
  isOwnAuthor(post.pandaId);

// What the creator sees on their own post ("Paywalled · 15 coins"), null for a free one.
export function paywallLabel(post: Gate): string | null {
  const { requiredTier, coinPrice } = post;
  const parts = [
    requiredTier ? tiers[requiredTier].name : null,
    coinPrice !== undefined ? `${coinPrice} coins` : null,
  ].filter(Boolean);
  return parts.length ? `Paywalled · ${parts.join(" or ")}` : null;
}
