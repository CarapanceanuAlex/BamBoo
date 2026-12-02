import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ScrollView, Text, View } from "react-native";

import { decorativeA11y, InkSeal } from "../../components/Decor";
import { EmptyState } from "../../components/EmptyState";
import { useAppTheme } from "../../theme";

export default function MoodScreen() {
  const { colors } = useAppTheme();
  return (
    <ScrollView className="flex-1" contentContainerClassName="px-6 pb-[138px]">
      <View className="mt-3 h-11 flex-row items-center justify-center gap-3">
        <Lantern />
        <Text
          accessibilityRole="header"
          className="text-[29px] font-extrabold text-ink"
        >
          Mood Lounge
        </Text>
        <Lantern />
      </View>

      <View className="mt-[10px] flex-row items-center justify-center gap-2">
        <InkSeal glyph="春" />
        <MaterialCommunityIcons
          name="eye-off-outline"
          size={17}
          color={colors.muted}
          {...decorativeA11y}
        />
        <Text className="shrink text-[12px] text-muted">
          For panda eyes only. Humans, look away.
        </Text>
      </View>

      <View
        className="mb-6 mt-[17px] flex-row items-center gap-3"
        {...decorativeA11y}
      >
        <View className="h-px flex-1 bg-primary opacity-40" />
        <Text className="text-[14px] text-primary">福</Text>
        <View className="h-px flex-1 bg-primary opacity-40" />
      </View>

      <EmptyState
        title="Nothing here yet"
        message="Real recommendations will appear here when they are available."
      />
    </ScrollView>
  );
}

function Lantern() {
  const { colors } = useAppTheme();
  // The shadow uses the theme's lucky color, so it stays on style.
  return (
    <View
      {...decorativeA11y}
      className="h-8 w-8 items-center justify-center rounded-full bg-lucky"
      style={{
        shadowColor: colors.lucky,
        shadowOpacity: 0.28,
        shadowRadius: 9,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      }}
    >
      <MaterialCommunityIcons
        name="lamp"
        size={18}
        color={colors.lanternGlyph}
      />
    </View>
  );
}
