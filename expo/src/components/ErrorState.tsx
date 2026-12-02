import { Text } from "react-native";

import { Button } from "./Button";
import { Card } from "./Card";
import type { StateAction } from "./EmptyState";

type ErrorStateProps = {
  message: string;
  title?: string;
  onRetry?: () => void;
  // A custom action (e.g. "Back to Matches") wins over the generic retry.
  action?: StateAction;
  // Replaces the Card default (rounded-[7px] p-7); items-center is always applied.
  className?: string;
};

export function ErrorState({
  message,
  title = "Something went wrong",
  onRetry,
  action,
  className,
}: ErrorStateProps) {
  const handler = action?.onPress ?? onRetry;
  return (
    <Card className={`items-center ${className ?? "rounded-[7px] p-7"}`}>
      <Text
        accessibilityRole="alert"
        className="mb-2 text-center text-[22px] font-extrabold text-danger"
      >
        {title}
      </Text>
      <Text className="text-center text-[15px] leading-[22px] text-muted">
        {message}
      </Text>
      {handler ? (
        <Button
          label={action?.label ?? "Try again"}
          onPress={handler}
          className="mt-5 min-h-[52px] flex-row items-center justify-center gap-2 px-6 py-4"
        />
      ) : null}
    </Card>
  );
}
