import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";

import { dataUrlBytes, MAX_CHAT_PHOTOS } from "../chatPhotos";
import { useGifsEnabled } from "../api/gifs";
import { toSentGif, type Gif } from "../gifsKlipy";
import { useSession } from "../state/session";
import { photoProblemMessage, photoSources, pickPhotos } from "../photoPick";
import { emojiStandIns, standInsToTokens, type EmojiName } from "../emojis";
import { useAppTheme } from "../theme";
import type { ChatPhoto, Gift, MessageExtras } from "../types";
import { ComposerTools, EmojiButton } from "./ComposerTools";
import { EmojiTray } from "./EmojiTray";
import { GifDraft } from "./GifDraft";
import { GifPicker } from "./GifPicker";
import { GiftTray } from "./GiftTray";

type ChatComposerProps = {
  // Photos and a GIF never go in the same message.
  onSend: (text: string, extras?: MessageExtras) => void;
  onGift: (gift: Gift) => void;
  // Home-indicator inset, so the opaque bar extends under it.
  bottomInset?: number;
};

const TOO_BIG =
  "Some photos are too large to send together. Try fewer or smaller ones.";

export function ChatComposer({
  onSend,
  onGift,
  bottomInset = 0,
}: ChatComposerProps) {
  const { colors, ui } = useAppTheme();
  const [text, setText] = useState("");
  // One tray at a time above the input (the paperclip menu is a popover).
  const [tray, setTray] = useState<"emoji" | "gif" | "gift" | null>(null);
  const { user } = useSession();
  const gifAvailable = useGifsEnabled();
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  // Grows with the text from one line (48) up to ~5 lines (124), then scrolls inside.
  const [contentHeight, setContentHeight] = useState(0);
  const inputHeight = Math.min(Math.max(contentHeight, ui(48)), ui(124));
  const [photos, setPhotos] = useState<ChatPhoto[]>([]);
  // A picked GIF waits here until Send (never together with photos).
  const [gifDraft, setGifDraft] = useState<Gif | null>(null);
  const input = useRef<TextInput>(null);
  const [photoError, setPhotoError] = useState("");
  // State lags a tick behind a fast second tap; the ref blocks it.
  const picking = useRef(false);
  const canSend =
    text.trim().length > 0 || photos.length > 0 || gifDraft !== null;

  const pick = async (source: "library" | "camera") => {
    const room = MAX_CHAT_PHOTOS - photos.length;
    if (picking.current || room <= 0) return;
    picking.current = true;
    setPhotoError("");
    try {
      const { added, problem } = await pickPhotos(
        source,
        room,
        photos.reduce(
          (sum, p) => sum + (p.dataUrl ? dataUrlBytes(p.dataUrl) : 0),
          0,
        ),
      );
      if (problem) setPhotoError(photoProblemMessage(problem, TOO_BIG));
      setPhotos((prev) => [...prev, ...added].slice(0, MAX_CHAT_PHOTOS));
    } finally {
      picking.current = false;
    }
  };

  const send = () => {
    if (!canSend) return;
    const extras: MessageExtras | undefined = gifDraft
      ? { gif: toSentGif(gifDraft) }
      : photos.length
        ? { photos }
        : undefined;
    onSend(standInsToTokens(text.trim()), extras);
    setPhotos([]);
    setGifDraft(null);
    setPhotoError("");
    setText("");
    // Web never reports a smaller content height, so shrink back to one line here.
    setContentHeight(0);
  };

  return (
    <View
      className="border-t border-border bg-card"
      style={{ paddingBottom: bottomInset }}
    >
      {tray === "emoji" ? (
        <EmojiTray
          onPick={(name: EmojiName) => setText((t) => t + emojiStandIns[name])}
        />
      ) : null}
      {tray === "gif" && user ? (
        <GifPicker
          customer={user.id}
          onPick={(picked: Gif) => {
            // Waits above the input like a photo; Send posts it with the typed caption.
            setGifDraft(picked);
            setTray(null);
            input.current?.focus();
          }}
          onClose={() => setTray(null)}
        />
      ) : null}
      {tray === "gift" ? (
        <GiftTray
          onGift={(gift) => {
            onGift(gift);
            setTray(null);
          }}
        />
      ) : null}
      {gifDraft ? (
        <View className="px-[18px] pt-3">
          <GifDraft gif={gifDraft} onRemove={() => setGifDraft(null)} />
        </View>
      ) : null}
      {photos.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="grow-0"
          contentContainerClassName="gap-2 px-[18px] pt-3"
        >
          {photos.map((photo, index) => (
            <View
              key={`${index}-${photo.uri}`}
              className="overflow-hidden rounded-md border border-border bg-ink"
              style={{ width: ui(64), height: ui(64) }}
            >
              <Image
                accessibilityLabel={`Photo ${index + 1} to send`}
                source={{ uri: photo.uri }}
                resizeMode="cover"
                style={{ width: "100%", height: "100%" }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${index + 1}`}
                hitSlop={10}
                onPress={() =>
                  setPhotos((prev) => prev.filter((p) => p !== photo))
                }
                className="absolute right-1 top-1 h-6 w-6 items-center justify-center rounded-full bg-card active:opacity-80"
              >
                <MaterialCommunityIcons
                  name="close"
                  size={ui(14)}
                  color={colors.ink}
                />
              </Pressable>
            </View>
          ))}
        </ScrollView>
      ) : null}
      {photoError ? (
        <Text
          accessibilityRole="alert"
          className="px-[18px] pt-2 text-caption text-danger"
        >
          {photoError}
        </Text>
      ) : null}
      <View className="flex-row items-end gap-1 px-3 py-3">
        <ComposerTools
          giftOpen={tray === "gift"}
          giftLabel="Send a gift"
          onToggleGift={() => setTray((v) => (v === "gift" ? null : "gift"))}
          onOpenMenu={() => setTray(null)}
          items={[
            ...photoSources().map(({ source, ...item }) => ({
              ...item,
              disabled: photos.length >= MAX_CHAT_PHOTOS || gifDraft !== null,
              onPress: () => void pick(source),
            })),
            // The api refuses photos together with a GIF, so GIF is offered only while no photos wait.
            ...(gifAvailable && photos.length === 0
              ? [
                  {
                    label: "GIF",
                    icon: "file-gif-box" as const,
                    active: tray === "gif",
                    onPress: () => setTray((v) => (v === "gif" ? null : "gif")),
                  },
                ]
              : []),
          ]}
        />
        <View
          className={`min-h-12 min-w-0 flex-1 flex-row items-end rounded-3xl border bg-background pl-4 pr-1 ${
            focused ? "border-primary" : "border-border-strong"
          }`}
        >
          <TextInput
            ref={input}
            accessibilityLabel="Message"
            multiline
            textAlignVertical="center"
            value={text}
            onChangeText={(next) => {
              // Web never reports a smaller content height, so re-measure from one line when text shrinks.
              if (Platform.OS === "web" && next.length < text.length) {
                setContentHeight(0);
              }
              setText(next);
            }}
            // Return sends instead of adding a line (native); the keyboard shows "Send".
            submitBehavior="submit"
            returnKeyType="send"
            onSubmitEditing={send}
            // Web: Enter sends, Shift+Enter still adds a line (skipped while an IME is composing).
            onKeyPress={(e) => {
              if (Platform.OS !== "web") return;
              const key = e.nativeEvent as unknown as KeyboardEvent;
              if (key.key === "Enter" && !key.shiftKey && !key.isComposing) {
                e.preventDefault();
                send();
              }
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onContentSizeChange={(e) =>
              setContentHeight(e.nativeEvent.contentSize.height)
            }
            placeholder="Message…"
            placeholderTextColor={colors.muted}
            className="min-w-0 flex-1 py-3 text-button leading-input text-ink"
            // Explicit height: web textareas ignore content size and default to 2 rows.
            style={{ height: inputHeight }}
          />
          <EmojiButton
            open={tray === "emoji"}
            onToggle={() => setTray((v) => (v === "emoji" ? null : "emoji"))}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          hitSlop={4}
          onPress={send}
          className={`h-12 w-12 items-center justify-center rounded-full active:opacity-80 ${
            canSend ? "bg-primary" : "bg-primary opacity-40"
          }`}
        >
          <MaterialCommunityIcons
            name="send"
            size={ui(20)}
            color={colors.onPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}
