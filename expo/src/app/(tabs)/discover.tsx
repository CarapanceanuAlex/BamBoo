import { Text, View } from "react-native";

import { InkSeal } from "../../components/Decor";
import { EmptyState } from "../../components/EmptyState";

export default function DiscoverScreen() {
  return (
    <View className="flex-1 px-6 pb-[110px]">
      <View className="mt-3 h-11 flex-row items-center justify-center gap-3">
        <InkSeal glyph="竹" />
        <Text
          accessibilityRole="header"
          className="text-center text-[29px] font-extrabold text-ink"
        >
          Discover
        </Text>
        <InkSeal glyph="竹" />
      </View>
      <EmptyState
        className="flex-1 justify-center rounded-lg p-7"
        title="No profiles yet"
        message="Panda profiles will appear here when they are available."
      />
    </View>
  );
}
