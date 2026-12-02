import { ActivityIndicator, Text, View } from "react-native";

import { useAppTheme } from "../theme";

type LoadingStateProps = {
  label?: string;
  className?: string;
};

export function LoadingState({ label, className }: LoadingStateProps) {
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? "Loading"}
      className={`items-center justify-center gap-3 ${className ?? "flex-1 p-7"}`}
    >
      <ActivityIndicator size="large" color={colors.primary} />
      {label ? (
        <Text className="text-center text-[15px] leading-[22px] text-muted">
          {label}
        </Text>
      ) : null}
    </View>
  );
}
