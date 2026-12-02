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
  const canSend = text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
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
          className="h-11 w-9 items-center justify-center active:opacity-80"
        >
          <MaterialCommunityIcons
            name={trayOpen ? "keyboard-outline" : "emoticon-happy-outline"}
            size={26}
            color={colors.ink}
          />
        </Pressable>
        <View className="min-h-11 max-h-[120px] flex-1 justify-center rounded-3xl border border-border bg-background px-4">
          <TextInput
            accessibilityLabel="Message"
            multiline
            value={text}
            onChangeText={setText}
            placeholder="Type a message…"
            placeholderTextColor={colors.muted}
            className="py-2 text-[16px] text-ink"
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
            canSend ? "bg-primary" : "bg-border opacity-50"
          }`}
        >
          <MaterialCommunityIcons
            name="send"
            size={20}
            color={canSend ? colors.onPrimary : colors.muted}
          />
        </Pressable>
      </View>
    </View>
  );
}
