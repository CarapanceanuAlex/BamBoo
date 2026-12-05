// The one source of truth for the paid tiers (payments are Mollie test mode only). The backend must enforce the same limits.
import type { MaterialCommunityIcons } from "@expo/vector-icons";

import { monthlyBonus } from "./shop";
import type {
  Boost,
  Perk,
  SwipeDirection,
  TierId,
  Usage,
  UsageKind,
} from "./types";

export const tierIds: TierId[] = ["free", "plus", "premium"];

export const tiers: Record<TierId, { name: string; priceMonthly: number }> = {
  free: { name: "Free", priceMonthly: 0 },
  plus: { name: "Bamboo+", priceMonthly: 4.99 },
  premium: { name: "Bamboo Premium", priceMonthly: 14.99 },
};

// What a tier gets per perk, as shown on the paywall; null = not included.
type PerkInfo = {
  label: string;
  // One line on what it does for you (the perk walkthrough after an upgrade).
  pitch: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  // The cheapest tier that lifts this limit or adds this perk.
  unlockedBy: TierId;
  values: Record<TierId, string | null>;
};

export const perks: Record<Perk, PerkInfo> = {
  likes: {
    label: "Likes",
    pitch: "Like every panda you fancy, without running out.",
    icon: "heart",
    unlockedBy: "plus",
    values: { free: "50 per day", plus: "Unlimited", premium: "Unlimited" },
  },
  superLikes: {
    label: "Super-likes",
    pitch: "Stand out: a super-like tells them you really mean it.",
    icon: "star",
    unlockedBy: "plus",
    values: { free: "1 per day", plus: "5 per day", premium: "Unlimited" },
  },
  undos: {
    label: "Undo",
    pitch: "Swiped too fast? Bring the last panda back.",
    icon: "undo-variant",
    unlockedBy: "plus",
    values: { free: "1 per day", plus: "Unlimited", premium: "Unlimited" },
  },
  whoLikedYou: {
    label: "See who liked you",
    pitch: "See every panda who already liked you, and match in one tap.",
    icon: "eye",
    unlockedBy: "plus",
    values: { free: null, plus: "Included", premium: "Included" },
  },
  noAds: {
    label: "No ads",
    pitch: "Just pandas in your deck, no ad cards in between.",
    icon: "advertisements-off",
    unlockedBy: "plus",
    values: { free: null, plus: "Included", premium: "Included" },
  },
  impostorRadar: {
    label: "Impostor radar",
    pitch: "A hint on red pandas posing as giants, so you can report them.",
    icon: "incognito",
    unlockedBy: "premium",
    values: { free: null, plus: null, premium: "Included" },
  },
  bambooBonus: {
    label: "Monthly bamboo",
    pitch: "Fresh bamboo lands in your wallet every month.",
    icon: "grass",
    unlockedBy: "plus",
    values: {
      free: null,
      plus: `${monthlyBonus.plus} bamboo every month`,
      premium: `${monthlyBonus.premium} bamboo every month`,
    },
  },
  boost: {
    label: "Weekly boost",
    pitch: "Be shown first to nearby pandas for 30 minutes, once a week.",
    icon: "rocket-launch",
    unlockedBy: "premium",
    values: { free: null, plus: null, premium: "30 min, once a week" },
  },
  goldSeal: {
    label: "Gold seal on your card",
    pitch: "A gold seal on your card shows everyone you are Premium.",
    icon: "seal",
    unlockedBy: "premium",
    values: { free: null, plus: null, premium: "Included" },
  },
};

export const perkIds = Object.keys(perks) as Perk[];

// null = unlimited.
export const limits: Record<TierId, Record<UsageKind, number | null>> = {
  free: { likes: 50, superLikes: 1, undos: 1 },
  plus: { likes: null, superLikes: 5, undos: null },
  premium: { likes: null, superLikes: null, undos: null },
};

export const BOOST_DURATION_MS = 30 * 60 * 1000;
export const BOOST_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

const rank = (tier: TierId) => tierIds.indexOf(tier);

export const tierHasPerk = (tier: TierId, perk: Perk) =>
  rank(tier) >= rank(perks[perk].unlockedBy);

// Unknown or missing values (e.g. a bad ?perk= param) give undefined.
export const asPerk = (value: unknown): Perk | undefined =>
  perkIds.find((perk) => perk === value);

// The daily limit a swipe spends; passes are free. A super-like does not spend a like.
export const swipeLimit: Partial<Record<SwipeDirection, UsageKind>> = {
  like: "likes",
  superlike: "superLikes",
};

// Remaining uses today; null = unlimited.
export function remaining(
  tier: TierId,
  usage: Usage,
  kind: UsageKind,
): number | null {
  const max = limits[tier][kind];
  return max === null ? null : Math.max(0, max - usage[kind]);
}

// Next local midnight after `now`.
export function nextMidnight(now: Date): Date {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next;
}

export const emptyUsage = (now: Date): Usage => ({
  likes: 0,
  superLikes: 0,
  undos: 0,
  resetsAt: nextMidnight(now).toISOString(),
});

// Counters from a past day start over.
export const currentUsage = (usage: Usage, now: Date): Usage =>
  now.getTime() >= new Date(usage.resetsAt).getTime() ? emptyUsage(now) : usage;

export type BoostPhase = "active" | "cooldown" | "ready";

export function boostPhase(
  boost: Boost,
  now: Date,
): { phase: BoostPhase; msLeft: number } {
  const t = now.getTime();
  const until = boost.activeUntil ? new Date(boost.activeUntil).getTime() : 0;
  if (until > t) return { phase: "active", msLeft: until - t };
  const available = new Date(boost.availableAt).getTime();
  if (available > t) return { phase: "cooldown", msLeft: available - t };
  return { phase: "ready", msLeft: 0 };
}

// "29:05" under an hour, "2d 4h" above.
export function formatCountdown(ms: number): string {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  if (total >= 3600) {
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    return days > 0
      ? `${days}d ${hours}h`
      : `${hours}h ${Math.floor((total % 3600) / 60)}m`;
  }
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}

// Demo renewal: one month ahead, clamped to the month's last day (Jan 31 gives Feb 28 or 29).
export function addMonth(from: Date): Date {
  const next = new Date(from);
  next.setDate(1);
  next.setMonth(next.getMonth() + 1);
  const lastDay = new Date(
    next.getFullYear(),
    next.getMonth() + 1,
    0,
  ).getDate();
  next.setDate(Math.min(from.getDate(), lastDay));
  return next;
}

// Prices are in EUR (chosen for the Mollie test setup).
export const CURRENCY = "EUR";
const SYMBOL = "€";

export const formatPrice = (tier: TierId) =>
  tier === "free"
    ? "Free"
    : `${SYMBOL}${tiers[tier].priceMonthly.toFixed(2)}/month`;
