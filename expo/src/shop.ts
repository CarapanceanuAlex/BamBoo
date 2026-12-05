// The one source for the shop: coin packs, exchange items, bamboo spend items, daily claim and monthly bonus. The backend must use the same values.
import type {
  CoinPack,
  ExchangeItem,
  ExchangeItemId,
  PackId,
  ShopItem,
  ShopItemId,
  TierId,
} from "./types";

// Panda coins are the only thing bought with money.
export const coinPacks: CoinPack[] = [
  { id: "small", coins: 60, price: 1.99 },
  { id: "medium", coins: 200, price: 4.99, tag: "Popular" },
  { id: "large", coins: 500, price: 9.99, tag: "Best value" },
];

// What coins buy. The bigger bamboo bundle is the better rate.
export const exchangeItems: ExchangeItem[] = [
  { id: "bamboo50", kind: "bamboo", quantity: 50, cost: 10 },
  { id: "bamboo220", kind: "bamboo", quantity: 220, cost: 40 },
  { id: "lantern", kind: "lantern", quantity: 1, cost: 30 },
  { id: "flute", kind: "flute", quantity: 1, cost: 60 },
];

// A flute shows who liked you for this long, on any plan. A lantern boosts for BOOST_DURATION_MS (tiers.ts).
export const FLUTE_DURATION_MS = 24 * 60 * 60 * 1000;

export const isFluteActive = (until: string | null | undefined, now: Date) =>
  !!until && new Date(until).getTime() > now.getTime();

// What bamboo buys: extras used once the daily tier limit is reached.
export const shopItems: ShopItem[] = [
  { id: "superLike1", kind: "superLikes", quantity: 1, cost: 15 },
  { id: "superLike3", kind: "superLikes", quantity: 3, cost: 40 },
  { id: "undo1", kind: "undos", quantity: 1, cost: 5 },
  { id: "undo5", kind: "undos", quantity: 5, cost: 20 },
];

export const DAILY_BAMBOO = 5;

// Credited when the user moves to that plan.
export const monthlyBonus: Record<TierId, number> = {
  free: 0,
  plus: 50,
  premium: 150,
};

// The demo account starts with some bamboo and coins, so the exchange can be tried.
export const DEMO_BAMBOO = 20;
export const DEMO_COINS = 30;

export const packById = (id: PackId): CoinPack =>
  coinPacks.find((pack) => pack.id === id) as CoinPack;

export const isPackId = (value: unknown): value is PackId =>
  coinPacks.some((pack) => pack.id === value);

export const itemById = (id: unknown): ShopItem | undefined =>
  shopItems.find((item) => item.id === id);

export const isShopItemId = (value: unknown): value is ShopItemId =>
  itemById(value) !== undefined;

export const exchangeById = (id: unknown): ExchangeItem | undefined =>
  exchangeItems.find((item) => item.id === id);

export const isExchangeItemId = (value: unknown): value is ExchangeItemId =>
  exchangeById(value) !== undefined;

export const formatPackPrice = (pack: CoinPack) =>
  `€${pack.price.toFixed(2)}`;
