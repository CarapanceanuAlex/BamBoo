import { Image, Text, View } from "react-native";

import { useAppTheme } from "../theme";
import { Button } from "./Button";
import { customEmojis, type EmojiName } from "../emojis";
import { decorativeA11y } from "./Decor";
import type { StateAction } from "./EmptyState";

type ErrorStateProps = {
  message: string;
  title?: string;
  onRetry?: () => void;
  // A custom action (e.g. "Back to Matches") wins over the generic retry.
  action?: StateAction;
  // A custom panda emoji shown above the title.
  emoji?: EmojiName;
  // No card or border: the message sits straight on the backdrop. Replaces the p-7 default.
  className?: string;
};

export function ErrorState({
  message,
  title = "Something went wrong",
  onRetry,
  action,
  emoji,
  className,
}: ErrorStateProps) {
  const { ui } = useAppTheme();
  const handler = action?.onPress ?? onRetry;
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
      ) : null}
      <Text
        accessibilityRole="alert"
        className="mb-2 text-center text-heading font-extrabold text-danger"
      >
        {title}
      </Text>
      <Text className="text-center text-body leading-body text-muted">
        {message}
      </Text>
      {handler ? (
        <Button
          label={action?.label ?? "Try again"}
          onPress={handler}
          className="mt-5 min-h-[52px] flex-row items-center justify-center gap-2 px-6 py-4"
        />
      ) : null}
    </View>
  );
}
