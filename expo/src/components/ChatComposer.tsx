import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, TextInput, View } from "react-native";

import type { EmojiName } from "../emojis";
import { useAppTheme } from "../theme";
import { EmojiTray } from "./EmojiTray";

type ChatComposerProps = {
  onSend: (text: string) => void;
  // Home-indicator inset, so the opaque bar extends under it.
  bottomInset?: number;
};

export function ChatComposer({ onSend, bottomInset = 0 }: ChatComposerProps) {
  const { colors } = useAppTheme();
  const [text, setText] = useState("");
  const [trayOpen, setTrayOpen] = useState(false);
  // Grows with the text from one line (40) up to ~4 lines (104), then scrolls inside.
  const [contentHeight, setContentHeight] = useState(0);
  const inputHeight = Math.min(Math.max(contentHeight, 40), 104);
  const canSend = text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    onSend(text.trim());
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
          onPick={(name: EmojiName) => setText((t) => `${t}:${name}:`)}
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
            size={26}
            color={colors.ink}
          />
        </Pressable>
        <View className="min-h-11 flex-1 justify-center rounded-3xl border border-border bg-background px-4">
          <TextInput
            accessibilityLabel="Message"
            multiline
            textAlignVertical="center"
            value={text}
            onChangeText={(next) => {
              // Web never reports a smaller content height, so re-measure from one line when text shrinks.
              if (next.length < text.length) setContentHeight(0);
              setText(next);
            }}
            onContentSizeChange={(e) =>
              setContentHeight(e.nativeEvent.contentSize.height)
            }
            placeholder="Type a message…"
            placeholderTextColor={colors.muted}
            className="py-[10px] text-[16px] leading-[20px] text-ink"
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
            size={20}
            color={colors.onPrimary}
          />
        </Pressable>
      </View>
    </View>
  );
}
