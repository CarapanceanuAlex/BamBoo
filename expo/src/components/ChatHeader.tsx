import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda } from "../types";
import { AiTag } from "./AiTag";
import { PandaAvatar } from "./PandaAvatar";

type ChatHeaderProps = {
  panda?: Panda;
  onBack: () => void;
  // Omitted when the chat does not exist.
  onMore?: () => void;
};

export function ChatHeader({ panda, onBack, onMore }: ChatHeaderProps) {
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
        {panda ? <PandaAvatar panda={panda} /> : null}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="shrink text-[22px] font-extrabold text-ink"
        >
          {panda?.name ?? "Chat"}
        </Text>
        {panda?.kind === "ai" ? <AiTag /> : null}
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
