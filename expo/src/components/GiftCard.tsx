import { Text, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Gift } from "../types";
import { CurrencyIcon } from "./Decor";

// A gift as a card: the item's picture and a line like "You sent 7 bamboo" (chat bubbles, Bamboon comments).
// `mine` = filled primary; `compact` = a smaller card that hugs its text (under a comment).
export function GiftCard({
  gift,
  text,
  mine = false,
  compact = false,
}: {
  gift: Gift;
  text: string;
  mine?: boolean;
  compact?: boolean;
}) {
  const { ui } = useAppTheme();
  return (
    <View
      className={`flex-row items-center rounded-2xl ${
        compact ? "gap-2 self-start px-3 py-2" : "gap-3 px-4 py-3"
      } ${mine ? "bg-primary" : "border border-border bg-card"}`}
      accessible
      accessibilityLabel={text}
    >
      <CurrencyIcon kind={gift.kind} size={ui(compact ? 32 : 48)} />
      <Text
        className={`shrink font-bold ${compact ? "text-caption" : "text-body"} ${
          mine ? "text-on-primary" : "text-ink"
        }`}
      >
        {text}
      </Text>
    </View>
  );
}
