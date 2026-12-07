import type { Panda } from "./index";

// Request and response shapes of src/api/, as the backend will send them.

// What a user edits about themselves; same fields a Panda shows on a card. No species: every user is a giant panda.
export type UserProfile = Pick<
  Panda,
  "name" | "age" | "bio" | "photos" | "interests" | "location" | "coords"
>;

export type User = {
  id: string;
  email: string;
  // null until the profile setup is done.
  profile: (UserProfile & Pick<Panda, "species">) | null;
};

export type LikeOptions = { superLike?: boolean };

// Saved per user (GET/PUT /me/preferences); Discover's filter sheet and Discovery preferences edit the same values.
export type DiscoveryPreferences = {
  minAge: number;
  maxAge: number;
  // null = any distance.
  maxDistanceKm: number | null;
  interests: string[];
};

// GET/PUT /me/privacy. The backend applies these to what other users see.
export type PrivacySettings = {
  showDistance: boolean;
  // Show my Notes status to matches.
  showStatus: boolean;
  // Hidden from Discover; chats with matches go on.
  paused: boolean;
};

// GET/PUT /me/notification-settings. Each flag turns one kind of notification on or off.
export type NotificationSettings = {
  newMatches: boolean;
  messages: boolean;
  superLikes: boolean;
  earnings: boolean;
};

// One event from GET /me/notifications (oldest first). Messages are not in the feed: the app sees them in the chats.
export type AppNotification = {
  id: string;
  kind: "match" | "message" | "earnings" | "superLike";
  createdAt: string;
  pandaId?: string;
  matchId?: string;
  postId?: string;
  coins?: number;
  // Earnings: how many unlocks this event stands for (grouped events).
  count?: number;
  // Message: what the chat list would show for it.
  preview?: string;
};

export type Block = { pandaId: string; blockedAt: string };

export type TierId = "free" | "plus" | "premium";
// A plan that costs money (what can unlock a Bamboon post).
export type PaidTier = Exclude<TierId, "free">;

// Paid features; the first three are also the counted daily limits (UsageKind).
export type Perk =
  | "likes"
  | "superLikes"
  | "undos"
  | "whoLikedYou"
  | "impostorRadar"
  | "boost"
  | "goldSeal"
  | "noAds"
  | "bambooBonus";

export type UsageKind = "likes" | "superLikes" | "undos";

export type Usage = Record<UsageKind, number> & {
  // Local midnight, when the counters go back to 0.
  resetsAt: string;
};

export type Boost = {
  // The next boost can start from here (a past time = available now).
  availableAt: string;
  // Set while a boost runs.
  activeUntil: string | null;
};

// GET /me/subscription. Limits per tier live in expo/src/tiers.ts and are enforced by the server.
export type Subscription = {
  tier: TierId;
  // Demo only: no real billing; null on Free.
  renewsAt: string | null;
  usage: Usage;
  boost: Boost;
};

// GET /me/likes-received: pandas that liked the user and are not matched yet.
export type LikesReceived = {
  count: number;
  // Empty on Free: the server sends only the count, never who they are.
  pandas: Panda[];
};

// Coin packs (bought with money), what coins buy and what bamboo buys; the catalogue lives in expo/src/shop.ts and the server owns the prices.
export type PackId = "small" | "medium" | "large";
export type ShopItemId = "superLike1" | "superLike3" | "undo1" | "undo5";
export type ExchangeItemId = "bamboo50" | "bamboo220" | "lantern" | "flute";

export type CoinPack = {
  id: PackId;
  coins: number;
  // EUR, Mollie test mode.
  price: number;
  tag?: "Popular" | "Best value";
};

export type ShopItem = {
  id: ShopItemId;
  kind: "superLikes" | "undos";
  quantity: number;
  // Price in bamboo.
  cost: number;
};

// Bought with coins: bamboo bundles, a lantern (30-minute boost) or a flute (24 hours of seeing who liked you).
export type ExchangeItem = {
  id: ExchangeItemId;
  kind: "bamboo" | "lantern" | "flute";
  quantity: number;
  // Price in coins.
  cost: number;
};

// GET /me/wallet. Extras are used after the daily tier limit is reached.
export type Wallet = {
  // Bought with money; spent on bamboo, lanterns and flutes.
  coins: number;
  bamboo: number;
  lanterns: number;
  flutes: number;
  // While in the future, who liked you is visible on any plan (a flute was played).
  likesUnlockedUntil: string | null;
  extraSuperLikes: number;
  extraUndos: number;
  // When the free daily claim is possible again (next local midnight); null = claimable now.
  nextDailyClaimAt: string | null;
};

// One of my paywalled posts in GET /me/earnings: only coin unlocks earn.
export type EarningsPost = {
  postId: string;
  caption: string;
  photoUrl?: string;
  coinPrice: number;
  unlocks: number;
  // My share of those unlocks.
  coins: number;
};

// GET /me/earnings. `totalCoins` is lifetime and survives deleting a post.
export type CreatorEarnings = {
  sharePercent: number;
  totalCoins: number;
  posts: EarningsPost[];
};
