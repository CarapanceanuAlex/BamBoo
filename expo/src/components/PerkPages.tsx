import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import { perks } from "../tiers";
import type { Perk, TierId, UnsplashPhoto } from "../types";
import { decorativeA11y } from "./Decor";
import { PhotoCredit } from "./PandaCard";

// Full-screen perk pages (payment success, leaving a plan): a panda photo on top, the perk below.

// A panda photo filling the top of a page, with its Unsplash credit (required wherever it shows).
export function PagePhoto({ photo }: { photo: UnsplashPhoto }) {
  return (
    <View className="w-full flex-1 gap-1" style={{ minHeight: 120 }}>
      <Image
        source={{ uri: photo.url }}
        accessibilityLabel={photo.alt}
        resizeMode="cover"
        style={{ flex: 1, width: "100%", borderRadius: 7 }}
      />
      <PhotoCredit photo={photo} links />
    </View>
  );
}

// One perk of `tier`. `losing`: the page tells what Free has instead (switching down).
export function PerkPage({
  id,
  tier,
  photo,
  losing = false,
}: {
  id: Perk;
  tier: TierId;
  photo: UnsplashPhoto;
  losing?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  const perk = perks[id];
  const premium = perk.unlockedBy === "premium";
  return (
    <View className="flex-1 items-center gap-3 pt-3">
      <PagePhoto photo={photo} />
      <View
        className={`items-center justify-center rounded-full ${premium ? "bg-gold" : "bg-primary"}`}
        style={{ width: ui(72), height: ui(72) }}
      >
        <MaterialCommunityIcons
          {...decorativeA11y}
          name={perk.icon}
          size={ui(36)}
          color={premium ? colors.onGold : colors.onPrimary}
        />
      </View>
      <Text
        accessibilityRole="header"
        className="text-center text-title font-extrabold text-ink"
      >
        {perk.label}
      </Text>
      {losing ? (
        <Text className="text-center text-lead font-bold text-danger">
          {perk.values.free ? `Back to ${perk.values.free}` : "Gone on Free"}
        </Text>
      ) : (
        <Text className="text-center text-lead font-bold text-primary">
          {perk.values[tier]}
        </Text>
      )}
      <Text className="px-4 text-center text-button text-ink">
        {/* Counted perks say what the plan gives now; "Included" ones need no line. */}
        {losing && perk.values.free ? `Now: ${perk.values[tier]}. ` : ""}
        {perk.pitch}
      </Text>
    </View>
  );
}
