import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import {
  Image,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { photoGrid } from "../chatPhotos";
import { giftAmount } from "../gifts";
import { customEmojis, splitEmojiTokens } from "../emojis";
import { InlineEmoji } from "./EmojiText";
import { useAppTheme } from "../theme";
import type { Message, Panda } from "../types";
import { CurrencyIcon } from "./Decor";
import { PandaAvatar } from "./PandaAvatar";
import { PhotoViewer } from "./PhotoViewer";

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
  const { colors, ui } = useAppTheme();
  const { width: screenWidth } = useWindowDimensions();
  const [viewing, setViewing] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const mine = message.sender === "me";
  const parts = splitEmojiTokens(message.text);
  const first = parts[0];
  const soloEmoji =
    parts.length === 1 && first.type === "emoji" ? first.name : undefined;

  const photos = message.photos ?? [];
  // Photo bubbles need a real width for the grid; the app column is at most 448 wide.
  const photoWidth = Math.min(ui(240), Math.min(screenWidth, 448) * 0.62);
  const cells = photoGrid(photos, photoWidth);
  const photoBlock = photos.length ? (
    <View
      className="flex-row flex-wrap overflow-hidden rounded-2xl"
      style={{ width: photoWidth, gap: 4 }}
    >
      {photos.map((photo, i) => (
        <Pressable
          key={`${i}-${photo.uri}`}
          accessibilityRole="imagebutton"
          accessibilityLabel={`Photo ${i + 1} of ${photos.length}. Tap to view`}
          onPress={() => setViewing(i)}
          className="bg-ink active:opacity-80"
          style={cells[i]}
        >
          <Image
            source={{ uri: photo.uri }}
            resizeMode="cover"
            style={cells[i]}
          />
        </Pressable>
      ))}
    </View>
  ) : null;

  const textBubble = (
    <View
      className={`shrink rounded-2xl px-4 py-2.5 ${
        mine ? "bg-primary" : "border border-border bg-card"
      }`}
    >
      <Text
        className={`text-body leading-bubble ${
          mine ? "text-on-primary" : "text-ink"
        }`}
      >
        {parts.map((part, i) =>
          part.type === "emoji" ? (
            <InlineEmoji key={i} name={part.name} fontSize={15} />
          ) : (
            part.value
          ),
        )}
      </Text>
    </View>
  );

  const giftBlock = message.gift ? (
    <View
      className={`flex-row items-center gap-3 rounded-2xl px-4 py-3 ${
        mine ? "bg-primary" : "border border-border bg-card"
      }`}
      accessible
      accessibilityLabel={`${mine ? "You sent" : "Sent you"} ${giftAmount(message.gift)}`}
    >
      <CurrencyIcon kind={message.gift.kind} size={ui(48)} />
      <Text
        className={`shrink text-body font-bold ${
          mine ? "text-on-primary" : "text-ink"
        }`}
      >
        {mine ? "You sent" : "Sent you"} {giftAmount(message.gift)}
      </Text>
    </View>
  ) : null;

  const content = giftBlock ? (
    giftBlock
  ) : photoBlock ? (
    <View className={`gap-1 ${mine ? "items-end" : "items-start"}`}>
      {photoBlock}
      {message.text.trim() ? textBubble : null}
      <PhotoViewer
        photos={photos}
        startIndex={viewing}
        onClose={() => setViewing(null)}
      />
    </View>
  ) : soloEmoji ? (
    <Image
      accessibilityLabel={`${soloEmoji} emoji`}
      source={customEmojis[soloEmoji]}
      style={{ width: 72, height: 72 }}
    />
  ) : (
    textBubble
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
          <Text className="text-meta font-bold text-danger">
            Failed — tap to retry
          </Text>
        ) : message.status === "sending" ? (
          <Text className="text-meta text-muted">Sending…</Text>
        ) : showStatus ? (
          <View className="flex-row items-center gap-1">
            <MaterialCommunityIcons
              name={message.read ? "check-all" : "check"}
              size={14}
              color={colors.muted}
            />
            <Text className="text-meta text-muted">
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
