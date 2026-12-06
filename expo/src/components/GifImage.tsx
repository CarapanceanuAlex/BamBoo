import { Image } from "react-native";

import { useAppTheme } from "../theme";
import type { SentGif } from "../types";

const GIF_MAX_WIDTH = 200;

// A sent GIF at its own shape, at most 200 wide (scaled with UI size), shared by comments and chat bubbles.
export function GifImage({
  gif,
  accessibilityLabel,
}: {
  gif: SentGif;
  // Left out where an outer group already names the GIF.
  accessibilityLabel?: string;
}) {
  const { ui } = useAppTheme();
  return (
    <Image
      accessibilityLabel={accessibilityLabel}
      source={{ uri: gif.url }}
      resizeMode="contain"
      className="bg-secondary"
      style={{
        width: ui(Math.min(GIF_MAX_WIDTH, gif.width)),
        aspectRatio: gif.width / gif.height,
        borderRadius: ui(8),
      }}
    />
  );
}
