import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import { InkSeal } from "./Decor";

type ChatHeaderProps = {
  name?: string;
  onBack: () => void;
  // Omitted when the chat does not exist.
  onMore?: () => void;
};

export function ChatHeader({ name, onBack, onMore }: ChatHeaderProps) {
  const { colors } = useAppTheme();
  return (
    <View className="mb-3 mt-3 h-11 flex-row items-center justify-between gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Matches"
        hitSlop={11}
        onPress={onBack}
        className="active:opacity-80"
      >
        <MaterialCommunityIcons
          name="arrow-left"
          size={22}
          color={colors.primary}
        />
      </Pressable>
      <View className="flex-1 flex-row items-center justify-center gap-2">
        {name ? <InkSeal glyph={name.charAt(0)} /> : null}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="shrink text-[22px] font-extrabold text-ink"
        >
          {name ?? "Chat"}
        </Text>
      </View>
      {onMore ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chat options"
          hitSlop={11}
          onPress={onMore}
          className="active:opacity-80"
        >
          <MaterialCommunityIcons
            name="dots-horizontal"
            size={22}
            color={colors.primary}
          />
        </Pressable>
      ) : (
        <View className="h-[22px] w-[22px]" />
      )}
    </View>
  );
}
