import type { Panda, TierId } from "./types";

// Free-plan ads in the swipe deck: every 6th card, alternating a plan ad and a shop ad.
export const adEvery = 6;

export type Ad =
  | { kind: "plan"; tier: Extract<TierId, "plus" | "premium"> }
  | { kind: "shop" };

export type DeckItem =
  | { kind: "panda"; key: string; panda: Panda }
  | { kind: "ad"; key: string; ad: Ad };

// `consumed` counts the cards already swiped off this deck (ads too), so a card keeps its slot
// (and so its ad or panda role and its key) as the deck shrinks. Never ends on an ad.
export function deckWithAds(
  pandas: Panda[],
  { enabled, consumed = 0 }: { enabled: boolean; consumed?: number },
): DeckItem[] {
  const items: DeckItem[] = [];
  let slot = consumed;
  for (const panda of pandas) {
    while (enabled && (slot + 1) % adEvery === 0) {
      const n = Math.floor(slot / adEvery);
      items.push({
        kind: "ad",
        key: `ad-${n}`,
        ad:
          n % 2 === 0
            ? { kind: "plan", tier: n % 4 === 0 ? "premium" : "plus" }
            : { kind: "shop" },
      });
      slot += 1;
    }
    items.push({ kind: "panda", key: panda.id, panda });
    slot += 1;
  }
  return items;
}
