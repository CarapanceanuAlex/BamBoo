import { Image, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda } from "../types";
import { decorativeA11y } from "./Decor";

// Round photo avatar; falls back to the ink initial when the panda has no photo.
// Decorative: the name is always read next to it.
export function PandaAvatar({
  panda,
  size: baseSize = 36,
}: {
  panda: Pick<Panda, "name" | "photos">;
  size?: number;
}) {
  const { ui } = useAppTheme();
  const size = ui(baseSize);
  const photo = panda.photos[0];
  return (
    <View
      {...decorativeA11y}
      className="shrink-0 items-center justify-center overflow-hidden rounded-full border border-ink bg-ink"
      style={{ width: size, height: size }}
    >
      {photo ? (
        <Image
          source={{ uri: photo.thumbUrl }}
          resizeMode="cover"
          style={{ width: size, height: size }}
        />
      ) : (
        <Text
          className="font-extrabold text-card"
          style={{ fontSize: size / 2 }}
        >
          {panda.name.charAt(0)}
        </Text>
      )}
    </View>
  );
}
