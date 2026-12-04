import { Image, Text } from "react-native";

import { customEmojis, splitEmojiTokens } from "../emojis";

// Text with :name: tokens shown as inline emoji images.
export function EmojiText({
  text,
  emojiSize = 14,
  className,
  numberOfLines,
}: {
  text: string;
  emojiSize?: number;
  className?: string;
  numberOfLines?: number;
}) {
  return (
    <Text className={className} numberOfLines={numberOfLines}>
      {splitEmojiTokens(text).map((part, i) =>
        part.type === "emoji" ? (
          <Image
            key={i}
            accessibilityLabel={`${part.name} emoji`}
            source={customEmojis[part.name]}
            style={{ width: emojiSize, height: emojiSize }}
          />
        ) : (
          part.value
        ),
      )}
    </Text>
  );
}
