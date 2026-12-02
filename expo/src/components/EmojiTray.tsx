import { Image, Pressable, View } from "react-native";

import { customEmojis, type EmojiName } from "../emojis";

export function EmojiTray({ onPick }: { onPick: (name: EmojiName) => void }) {
  return (
    <View className="flex-row flex-wrap gap-3 border-b border-border px-[18px] py-3">
      {(Object.keys(customEmojis) as EmojiName[]).map((name) => (
        <Pressable
          key={name}
          accessibilityRole="button"
          accessibilityLabel={`Insert ${name} emoji`}
          onPress={() => onPick(name)}
          className="active:opacity-80"
        >
          <Image
            source={customEmojis[name]}
            style={{ width: 40, height: 40 }}
          />
        </Pressable>
      ))}
    </View>
  );
}
