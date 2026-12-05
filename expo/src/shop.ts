// The one source for the bamboo shop: packs, spend items, daily claim and monthly bonus. The backend must use the same values.
import type { BambooPack, PackId, ShopItem, ShopItemId, TierId } from "./types";

export const bambooPacks: BambooPack[] = [
  { id: "small", bamboo: 50, price: 1.99 },
  { id: "medium", bamboo: 150, price: 4.99, tag: "Popular" },
  { id: "large", bamboo: 400, price: 9.99, tag: "Best value" },
];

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

// The demo account starts with some bamboo.
export const DEMO_BAMBOO = 20;

export const packById = (id: PackId): BambooPack =>
  bambooPacks.find((pack) => pack.id === id) as BambooPack;

export const isPackId = (value: unknown): value is PackId =>
  bambooPacks.some((pack) => pack.id === value);

export const itemById = (id: unknown): ShopItem | undefined =>
  shopItems.find((item) => item.id === id);

export const isShopItemId = (value: unknown): value is ShopItemId =>
  itemById(value) !== undefined;

export const formatPackPrice = (pack: BambooPack) =>
  `€${pack.price.toFixed(2)}`;
