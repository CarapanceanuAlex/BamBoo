import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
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

import {
  dataUrlBytes,
  MAX_CHAT_PHOTOS,
  MAX_IMAGE_BYTES,
  MAX_TOTAL_IMAGE_BYTES,
  toDataUrl,
} from "../chatPhotos";
import { shrinkForWeb } from "../webImage";
import { emojiStandIns, standInsToTokens, type EmojiName } from "../emojis";
import { useAppTheme } from "../theme";
import type { ChatPhoto, Gift } from "../types";
import { AppModal } from "./AppModal";
import { EmojiTray } from "./EmojiTray";
import { GiftTray } from "./GiftTray";

type ChatComposerProps = {
  onSend: (text: string, photos?: ChatPhoto[]) => void;
  onGift: (gift: Gift) => void;
  // Home-indicator inset, so the opaque bar extends under it.
  bottomInset?: number;
};

export function ChatComposer({
  onSend,
  onGift,
  bottomInset = 0,
}: ChatComposerProps) {
  const { colors, ui } = useAppTheme();
  const [text, setText] = useState("");
  // One tray at a time above the input.
  const [tray, setTray] = useState<"emoji" | "gift" | null>(null);
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  // While there is text, photo and gift fold behind one button; tapping it shows them until the next keystroke.
  const [toolsOpen, setToolsOpen] = useState(false);
  const collapsed = text.length > 0 && !toolsOpen;
  // Grows with the text from one line (48) up to ~5 lines (124), then scrolls inside.
  const [contentHeight, setContentHeight] = useState(0);
  const inputHeight = Math.min(Math.max(contentHeight, ui(48)), ui(124));
  const [photos, setPhotos] = useState<ChatPhoto[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [photoError, setPhotoError] = useState("");
  // State lags a tick behind a fast second tap; the ref blocks it.
  const picking = useRef(false);
  const canSend = text.trim().length > 0 || photos.length > 0;

  const pick = async (source: "library" | "camera") => {
    setChoosing(false);
    const room = MAX_CHAT_PHOTOS - photos.length;
    if (picking.current || room <= 0) return;
    picking.current = true;
    setPhotoError("");
    try {
      // Only the camera needs a permission: the system photo picker works without library access.
      if (source === "camera") {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          setPhotoError(
            "Allow camera access in your settings to take a photo.",
          );
          return;
        }
      }
      const options = {
        mediaTypes: ["images"],
        quality: 0.5,
        base64: true,
        allowsMultipleSelection: source === "library",
        selectionLimit: room,
      } satisfies ImagePicker.ImagePickerOptions;
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const added: ChatPhoto[] = [];
      let tooBig = false;
      let unreadable = false;
      // The server caps a message's photos in total too, so stop adding before that cap, not after.
      let total = photos.reduce(
        (sum, p) => sum + (p.dataUrl ? dataUrlBytes(p.dataUrl) : 0),
        0,
      );
      for (const asset of result.assets.slice(0, room)) {
        let photo: ChatPhoto | null = null;
        if (Platform.OS === "web") {
          const shrunk = await shrinkForWeb(asset.uri);
          if (shrunk) photo = { uri: asset.uri, ...shrunk };
          else unreadable = true;
        } else if (asset.base64) {
          photo = {
            uri: asset.uri,
            width: asset.width,
            height: asset.height,
            dataUrl: toDataUrl(asset.base64),
          };
        } else unreadable = true;
        if (!photo) continue;
        const bytes = dataUrlBytes(photo.dataUrl ?? "");
        if (bytes > MAX_IMAGE_BYTES || total + bytes > MAX_TOTAL_IMAGE_BYTES) {
          tooBig = true;
          continue;
        }
        total += bytes;
        added.push(photo);
      }
      if (unreadable) setPhotoError("Could not add the photo.");
      else if (tooBig) {
        setPhotoError(
          "Some photos are too large to send together. Try fewer or smaller ones.",
        );
      }
      setPhotos((prev) => [...prev, ...added].slice(0, MAX_CHAT_PHOTOS));
    } catch {
      setPhotoError("Could not add the photo.");
    } finally {
      picking.current = false;
    }
  };

  const send = () => {
    if (!canSend) return;
    onSend(standInsToTokens(text.trim()), photos.length ? photos : undefined);
    setPhotos([]);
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
      {tray === "gift" ? (
        <GiftTray
          onGift={(gift) => {
            onGift(gift);
            setTray(null);
          }}
        />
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
        {/* Typing folds photo and gift into one button, so the text gets the row (like Messenger). */}
        {collapsed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="More: photos and gifts"
            hitSlop={4}
            onPress={() => setToolsOpen(true)}
            className="h-12 w-10 items-center justify-center rounded-full active:opacity-80"
          >
            <MaterialCommunityIcons
              name="plus-circle-outline"
              size={ui(26)}
              color={colors.ink}
            />
          </Pressable>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add photos"
              hitSlop={4}
              disabled={photos.length >= MAX_CHAT_PHOTOS}
              accessibilityState={{
                disabled: photos.length >= MAX_CHAT_PHOTOS,
              }}
              onPress={() => setChoosing(true)}
              className={`h-12 w-10 items-center justify-center rounded-full active:opacity-80 ${
                photos.length >= MAX_CHAT_PHOTOS ? "opacity-40" : ""
              }`}
            >
              <MaterialCommunityIcons
                name="image-outline"
                size={ui(26)}
                color={colors.ink}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                tray === "gift" ? "Close gifts" : "Send a gift"
              }
              hitSlop={8}
              onPress={() => setTray((v) => (v === "gift" ? null : "gift"))}
              className="h-12 w-10 items-center justify-center rounded-full active:opacity-80"
            >
              <MaterialCommunityIcons
                name={tray === "gift" ? "keyboard-outline" : "gift-outline"}
                size={ui(26)}
                color={colors.ink}
              />
            </Pressable>
          </>
        )}
        <View
          className={`min-h-12 min-w-0 flex-1 flex-row items-end rounded-3xl border bg-background pl-4 pr-1 ${
            focused ? "border-primary" : "border-border-strong"
          }`}
        >
          <TextInput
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
              setToolsOpen(false);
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tray === "emoji" ? "Keyboard" : "Emoji"}
            hitSlop={8}
            onPress={() => setTray((v) => (v === "emoji" ? null : "emoji"))}
            className="h-12 w-9 items-center justify-center active:opacity-80"
          >
            <MaterialCommunityIcons
              name={
                tray === "emoji" ? "keyboard-outline" : "emoticon-happy-outline"
              }
              size={ui(24)}
              color={colors.ink}
            />
          </Pressable>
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
      <AppModal
        visible={choosing}
        onClose={() => setChoosing(false)}
        title="Send photos"
        primaryAction={{
          label: "Photo library",
          onPress: () => void pick("library"),
        }}
        // Web has no camera API here; its file picker covers the library.
        secondaryAction={
          Platform.OS === "web"
            ? { label: "Cancel", onPress: () => setChoosing(false) }
            : { label: "Take photo", onPress: () => void pick("camera") }
        }
        extraActions={
          Platform.OS === "web"
            ? undefined
            : [{ label: "Cancel", onPress: () => setChoosing(false) }]
        }
      />
    </View>
  );
}
