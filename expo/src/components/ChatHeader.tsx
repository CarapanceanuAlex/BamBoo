import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import type { Panda } from "../types";
import { AiTag } from "./AiTag";
import { TierBadge } from "./Decor";
import { PandaAvatar } from "./PandaAvatar";

type ChatHeaderProps = {
  panda?: Panda;
  onBack: () => void;
  // Omitted when the chat does not exist.
  onMore?: () => void;
};

export function ChatHeader({ panda, onBack, onMore }: ChatHeaderProps) {
  const { colors, ui } = useAppTheme();
  return (
    <View className="mb-3 mt-3 h-11 flex-row items-center justify-between gap-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Matches"
        hitSlop={8}
        onPress={onBack}
        className="-ml-2 h-11 w-11 items-center justify-center active:opacity-80"
      >
        <MaterialCommunityIcons
          name="arrow-left"
          size={ui(26)}
          color={colors.primary}
        />
      </Pressable>
      <View className="flex-1 flex-row items-center justify-center gap-2">
        {panda ? <PandaAvatar panda={panda} /> : null}
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          className="shrink text-heading font-extrabold text-ink"
        >
          {panda?.name ?? "Chat"}
        </Text>
        <TierBadge tier={panda?.tier} size="sm" />
        {panda?.kind === "ai" ? <AiTag /> : null}
      </View>
      {onMore ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Chat options"
          hitSlop={8}
          onPress={onMore}
          className="-mr-2 h-11 w-11 items-center justify-center active:opacity-80"
        >
          <MaterialCommunityIcons
            name="dots-horizontal"
            size={ui(26)}
            color={colors.primary}
          />
        </Pressable>
      ) : (
        <View className="-mr-2 h-11 w-11" />
      )}
    </View>
  );
}
