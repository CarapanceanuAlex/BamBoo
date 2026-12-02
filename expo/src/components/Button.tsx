import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text } from "react-native";

import { useAppTheme } from "../theme";

type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  disabled?: boolean;
  loading?: boolean;
  // Replaces the default layout classes (min height, padding), like BambooFrame; the variant look stays.
  className?: string;
};

const layout = "min-h-[52px] flex-row items-center justify-center gap-2 py-4";

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  disabled = false,
  loading = false,
  className,
}: ButtonProps) {
  const { colors } = useAppTheme();
  const isPrimary = variant === "primary";
  const fg = isPrimary ? colors.onPrimary : colors.primary;
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`rounded-full active:opacity-80 ${
        isPrimary ? "bg-primary" : "border-2 border-primary"
      } ${disabled ? "opacity-50" : ""} ${className ?? layout}`}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={20} color={fg} />
      ) : null}
      <Text
        className={`text-[16px] font-bold ${
          isPrimary ? "text-on-primary" : "text-primary"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
