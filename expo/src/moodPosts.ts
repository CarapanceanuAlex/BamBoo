import { tiers } from "./tiers";
import type { MoodPost, PaidTier, TierId } from "./types";

const rank: Record<TierId, number> = { free: 0, plus: 1, premium: 2 };

type Gate = Pick<MoodPost, "requiredTier" | "coinPrice">;

// Whether a user on `tier` cannot see the post yet: a plan that meets `requiredTier`, or a coin purchase, opens it.
export function isPostLocked(
  post: Gate,
  tier: TierId,
  bought: boolean,
): boolean {
  if (!post.requiredTier && post.coinPrice === undefined) return false;
  if (bought) return false;
  return !(post.requiredTier && rank[tier] >= rank[post.requiredTier]);
}

// Why a coin unlock cannot go ahead, or null when it can.
export function coinUnlockError(post: Gate, coins: number): string | null {
  if (post.coinPrice === undefined) {
    return "This post cannot be unlocked with coins.";
  }
  return coins < post.coinPrice ? "Not enough coins." : null;
}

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

// Why a new post is refused, or null when it is fine (the api checks the same).
export function newPostError(input: {
  hasPhoto: boolean;
  caption: string;
  coinPrice?: number;
  requiredTier?: string;
}): string | null {
  if (!input.hasPhoto) return "Add a photo.";
  if (input.caption.length > MAX_CAPTION_LENGTH) {
    return `Captions can be up to ${MAX_CAPTION_LENGTH} characters.`;
  }
  const { coinPrice, requiredTier } = input;
  if (
    coinPrice !== undefined &&
    (!Number.isInteger(coinPrice) ||
      coinPrice < MIN_COIN_PRICE ||
      coinPrice > MAX_COIN_PRICE)
  ) {
    return `A price is ${MIN_COIN_PRICE} to ${MAX_COIN_PRICE} coins.`;
  }
  if (
    requiredTier !== undefined &&
    requiredTier !== "plus" &&
    requiredTier !== "premium"
  ) {
    return "That plan cannot unlock a post.";
  }
  return null;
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

// Creators keep this share of every coin unlock of their posts; the platform keeps the rest.
export const CREATOR_SHARE_PERCENT = 80;

// Coins credited to the creator for one unlock at `coins` (rounded down). Plan-only posts have no price, so earn nothing.
export const creatorShare = (coins: number) =>
  Math.floor((coins * CREATOR_SHARE_PERCENT) / 100);
