import type { Gift, GiftKind } from "./types";

// Items one panda can send another in chat (never coins), and how they read in text.
export const giftNames: Record<GiftKind, { one: string; many: string }> = {
  bamboo: { one: "bamboo", many: "bamboo" },
  lantern: { one: "lantern", many: "lanterns" },
  flute: { one: "flute", many: "flutes" },
};

// Most of one item per gift (server and mock agree).
export const MAX_GIFT_COUNT = 99;

export const giftKinds: GiftKind[] = ["bamboo", "lantern", "flute"];

export function giftLabel(kind: GiftKind): string {
  return giftNames[kind].one.replace(/^./, (c) => c.toUpperCase());
}

// "1 lantern", "2 flutes".
export function giftAmount(gift: Gift): string {
  const names = giftNames[gift.kind];
  return `${gift.count} ${gift.count === 1 ? names.one : names.many}`;
}

// Plain-text stand-in for the model, like photoNote.
export function giftNote(gift: Gift): string {
  return `[they sent you a gift: ${giftAmount(gift)}]`;
}
