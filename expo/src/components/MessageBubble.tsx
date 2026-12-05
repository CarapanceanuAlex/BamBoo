import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { customEmojis, splitEmojiTokens } from "../emojis";
import { useAppTheme } from "../theme";
import type { Message, Panda } from "../types";
import { PandaAvatar } from "./PandaAvatar";

type MessageBubbleProps = {
  message: Message;
  panda: Pick<Panda, "name" | "photos">;
  // True on the last message sent by "me": shows Sent / Read.
  showStatus?: boolean;
  // Called when a failed message is tapped.
  onRetry?: () => void;
};

export function MessageBubble({
  message,
  panda,
  showStatus = false,
  onRetry,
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
    const failed = message.status === "failed";
    return (
      <View className="items-end gap-1">
        {failed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Message failed to send. Tap to retry"
            onPress={onRetry}
            className="max-w-[80%] active:opacity-80"
          >
            {content}
          </Pressable>
        ) : (
          <View className="max-w-[80%]">{content}</View>
        )}
        {failed ? (
          <Text className="text-[12px] font-bold text-danger">
            Failed — tap to retry
          </Text>
        ) : message.status === "sending" ? (
          <Text className="text-[12px] text-muted">Sending…</Text>
        ) : showStatus ? (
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
      <PandaAvatar panda={panda} />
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
