import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Platform, Pressable, TextInput, View } from "react-native";

import { emojiStandIns, standInsToTokens, type EmojiName } from "../emojis";
import { useAppTheme } from "../theme";
import { EmojiTray } from "./EmojiTray";

type ChatComposerProps = {
  onSend: (text: string) => void;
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
  const canSend = text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    onSend(standInsToTokens(text.trim()));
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
      <View className="flex-row items-end gap-2 px-[18px] py-3">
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
    </View>
  );
}
