import { Image, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import { Button } from "./Button";
import { customEmojis, type EmojiName } from "../emojis";
import { decorativeA11y, InkSeal } from "./Decor";

export type StateAction = { label: string; onPress: () => void };

type EmptyStateProps = {
  title: string;
  message: string;
  glyph?: string;
  // A custom panda emoji shown above the title, in place of the ink seal.
  emoji?: EmojiName;
  action?: StateAction;
  // No card or border: the message sits straight on the backdrop. Replaces the p-7 default.
  className?: string;
};

export function EmptyState({
  title,
  message,
  glyph,
  emoji,
  action,
  className,
}: EmptyStateProps) {
  const { ui } = useAppTheme();
  return (
    <View className={`items-center ${className ?? "p-7"}`}>
      {emoji ? (
        <Image
          {...decorativeA11y}
          source={customEmojis[emoji]}
          resizeMode="contain"
          className="mb-3"
          style={{ width: ui(72), height: ui(72) }}
        />
      ) : glyph ? (
        <View className="mb-3">
          <InkSeal glyph={glyph} />
        </View>
      ) : null}
      <Text className="mb-2 text-center text-heading font-extrabold text-primary">
        {title}
      </Text>
      <Text className="text-center text-body leading-body text-muted">
        {message}
      </Text>
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          className="mt-5 min-h-[52px] flex-row items-center justify-center gap-2 px-6 py-4"
        />
      ) : null}
    </View>
  );
}
