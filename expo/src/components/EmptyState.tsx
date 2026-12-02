import { Text, View } from "react-native";

import { Button } from "./Button";
import { Card } from "./Card";
import { InkSeal } from "./Decor";

export type StateAction = { label: string; onPress: () => void };

type EmptyStateProps = {
  title: string;
  message: string;
  glyph?: string;
  action?: StateAction;
  // Replaces the Card default (rounded-[7px] p-7); items-center is always applied.
  className?: string;
};

export function EmptyState({
  title,
  message,
  glyph,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card className={`items-center ${className ?? "rounded-[7px] p-7"}`}>
      {glyph ? (
        <View className="mb-3">
          <InkSeal glyph={glyph} />
        </View>
      ) : null}
      <Text className="mb-2 text-center text-[22px] font-extrabold text-primary">
        {title}
      </Text>
      <Text className="text-center text-[15px] leading-[22px] text-muted">
        {message}
      </Text>
      {action ? (
        <Button
          label={action.label}
          onPress={action.onPress}
          className="mt-5 min-h-[52px] flex-row items-center justify-center gap-2 px-6 py-4"
        />
      ) : null}
    </Card>
  );
}
