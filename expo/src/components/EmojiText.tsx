import { Image, Platform, Text, type ImageStyle } from "react-native";

import { customEmojis, splitEmojiTokens, type EmojiName } from "../emojis";
import { useAppTheme } from "../theme";

// Web: centre the image on the text line (like Twemoji) instead of resting it on the baseline, where it pokes above.
// RN's type only knows keyword values; react-native-web passes this through to CSS.
const webAlign =
  Platform.OS === "web"
    ? ({ verticalAlign: "-0.3em" } as unknown as ImageStyle)
    : undefined;

// A custom emoji inside a Text, sized from that text's font size (px at Medium) so it follows Text size.
export function InlineEmoji({
  name,
  fontSize,
}: {
  name: EmojiName;
  fontSize: number;
}) {
  const { textScale } = useAppTheme();
  const size = Math.round(fontSize * 1.3 * textScale);
  return (
    <Image
      accessibilityLabel={`${name} emoji`}
      source={customEmojis[name]}
      style={[{ width: size, height: size }, webAlign]}
    />
  );
}

// Text with :name: tokens shown as inline emoji images. `fontSize`: the px size of the text class at Medium.
export function EmojiText({
  text,
  fontSize = 14,
  className,
  numberOfLines,
}: {
  text: string;
  fontSize?: number;
  className?: string;
  numberOfLines?: number;
}) {
  return (
    <Text className={className} numberOfLines={numberOfLines}>
      {splitEmojiTokens(text).map((part, i) =>
        part.type === "emoji" ? (
          <InlineEmoji key={i} name={part.name} fontSize={fontSize} />
        ) : (
          part.value
        ),
      )}
    </Text>
  );
}
