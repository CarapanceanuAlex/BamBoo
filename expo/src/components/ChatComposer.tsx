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
import type { ChatPhoto } from "../types";
import { AppModal } from "./AppModal";
import { EmojiTray } from "./EmojiTray";

type ChatComposerProps = {
  onSend: (text: string, photos?: ChatPhoto[]) => void;
  // Home-indicator inset, so the opaque bar extends under it.
  bottomInset?: number;
};

export function ChatComposer({ onSend, bottomInset = 0 }: ChatComposerProps) {
  const { colors, ui } = useAppTheme();
  const [text, setText] = useState("");
  const [trayOpen, setTrayOpen] = useState(false);
  // Web has no focus ring on inputs (global.css), so the pill border shows focus instead.
  const [focused, setFocused] = useState(false);
  // Grows with the text from one line (40) up to ~4 lines (104), then scrolls inside.
  const [contentHeight, setContentHeight] = useState(0);
  const inputHeight = Math.min(Math.max(contentHeight, 40), 104);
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
      {trayOpen ? (
        <EmojiTray
          onPick={(name: EmojiName) => setText((t) => t + emojiStandIns[name])}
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
      <View className="flex-row items-end gap-2 px-[18px] py-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add photos"
          hitSlop={4}
          disabled={photos.length >= MAX_CHAT_PHOTOS}
          accessibilityState={{ disabled: photos.length >= MAX_CHAT_PHOTOS }}
          onPress={() => setChoosing(true)}
          className={`h-11 w-11 items-center justify-center rounded-full active:opacity-80 ${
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
          accessibilityLabel={trayOpen ? "Keyboard" : "Emoji"}
          hitSlop={8}
          onPress={() => setTrayOpen((v) => !v)}
          className="h-11 w-11 items-center justify-center rounded-full active:opacity-80"
        >
          <MaterialCommunityIcons
            name={trayOpen ? "keyboard-outline" : "emoticon-happy-outline"}
            size={ui(26)}
            color={colors.ink}
          />
        </Pressable>
        <View
          className={`min-h-11 flex-1 justify-center rounded-3xl border bg-background px-4 ${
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
            placeholder="Type a message…"
            placeholderTextColor={colors.muted}
            className="py-[10px] text-button leading-input text-ink"
            // Explicit height: web textareas ignore content size and default to 2 rows.
            style={{ height: inputHeight }}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend }}
          disabled={!canSend}
          hitSlop={4}
          onPress={send}
          className={`h-11 w-11 items-center justify-center rounded-full active:opacity-80 ${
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
