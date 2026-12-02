import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { customEmojis, splitEmojiTokens } from "../emojis";
import { useAppTheme } from "../theme";
import type { Message } from "../types";
import { InkSeal } from "./Decor";

type MessageBubbleProps = {
  message: Message;
  // First letter of the panda's name, shown as the avatar seal.
  pandaInitial: string;
  // True on the last message sent by "me": shows Sent / Read.
  showStatus?: boolean;
};

export function MessageBubble({
  message,
  pandaInitial,
  showStatus = false,
}: MessageBubbleProps) {
  const { colors } = useAppTheme();
  const [liked, setLiked] = useState(false);
  const mine = message.sender === "me";
  const parts = splitEmojiTokens(message.text);
  const first = parts[0];
  const soloEmoji =
    parts.length === 1 && first.type === "emoji" ? first.name : undefined;

  const content = soloEmoji ? (
    <Image
      accessibilityLabel={`${soloEmoji} emoji`}
      source={customEmojis[soloEmoji]}
      style={{ width: 72, height: 72 }}
    />
  ) : (
    <View
      className={`shrink rounded-2xl px-4 py-[10px] ${
        mine ? "bg-primary" : "border border-border bg-card"
      }`}
    >
      <Text
        className={`text-[15px] leading-[21px] ${
          mine ? "text-on-primary" : "text-ink"
        }`}
      >
        {parts.map((part, i) =>
          part.type === "emoji" ? (
            <Image
              key={i}
              accessibilityLabel={`${part.name} emoji`}
              source={customEmojis[part.name]}
              style={{ width: 20, height: 20 }}
            />
          ) : (
            part.value
          ),
        )}
      </Text>
    </View>
  );

  if (mine) {
    return (
      <View className="items-end gap-1">
        <View className="max-w-[80%]">{content}</View>
        {showStatus ? (
          <View className="flex-row items-center gap-1">
            <MaterialCommunityIcons
              name={message.read ? "check-all" : "check"}
              size={14}
              color={colors.muted}
            />
            <Text className="text-[12px] text-muted">
              {message.read ? "Read" : "Sent"}
            </Text>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View className="flex-row items-end gap-2">
      <InkSeal glyph={pandaInitial} />
      <View className="max-w-[70%]">{content}</View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={liked ? "Unlike message" : "Like message"}
        accessibilityState={{ selected: liked }}
        hitSlop={10}
        onPress={() => setLiked((v) => !v)}
        className="mb-1 active:opacity-80"
      >
        <MaterialCommunityIcons
          name={liked ? "heart" : "heart-outline"}
          size={18}
          color={liked ? colors.lucky : colors.muted}
        />
      </Pressable>
    </View>
  );
}
