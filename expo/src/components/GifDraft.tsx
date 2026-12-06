import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image, Pressable, View } from "react-native";

import type { Gif } from "../gifsKlipy";
import { useAppTheme } from "../theme";

// The GIF waiting in a composer: a small preview with an X, like a photo about to be sent.
export function GifDraft({
  gif,
  onRemove,
}: {
  gif: Gif;
  onRemove: () => void;
}) {
  const { colors, ui } = useAppTheme();
  const height = ui(64);
  return (
    <View
      className="self-start overflow-hidden rounded-md border border-border bg-secondary"
      style={{ height, width: Math.round(height * (gif.width / gif.height)) }}
    >
      <Image
        accessibilityLabel={`GIF to send${gif.title ? `: ${gif.title}` : ""}`}
        source={{ uri: gif.previewUrl }}
        resizeMode="cover"
        style={{ width: "100%", height: "100%" }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Remove the GIF"
        hitSlop={10}
        onPress={onRemove}
        className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-card active:opacity-80"
      >
        <MaterialCommunityIcons name="close" size={ui(14)} color={colors.ink} />
      </Pressable>
    </View>
  );
}
