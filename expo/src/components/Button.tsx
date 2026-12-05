import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, Text } from "react-native";

import { useAppTheme } from "../theme";
import { Shine } from "./Shine";

type ButtonProps = {
  label: string;
  onPress: () => void;
  // "gold" is for paid-plan actions (Premium's color); "danger" for destructive ones (delete account).
  variant?: "primary" | "secondary" | "gold" | "danger";
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  // A picture instead of an icon (the Shop's currency art).
  leading?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  // Read by screen readers instead of label, when the label alone (a price) says too little.
  accessibilityLabel?: string;
  // Purchase buttons: a light sweep and twinkling sparkles (while enabled).
  shiny?: boolean;
  // Replaces the default layout classes (min height, padding), like BambooFrame; the variant look stays.
  className?: string;
};

const layout = "min-h-[52px] flex-row items-center justify-center gap-2 py-4";

const variants = {
  primary: { box: "bg-primary", text: "text-on-primary", fg: "onPrimary" },
  secondary: {
    box: "border-2 border-primary",
    text: "text-primary",
    fg: "primary",
  },
  gold: { box: "bg-gold", text: "text-on-gold", fg: "onGold" },
  danger: { box: "border-2 border-danger", text: "text-danger", fg: "danger" },
} as const;

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  leading,
  disabled = false,
  loading = false,
  className,
  accessibilityLabel,
  shiny = false,
}: ButtonProps) {
  const { colors, ui } = useAppTheme();
  const look = variants[variant];
  const fg = colors[look.fg];
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      className={`rounded-full active:opacity-80 ${look.box} ${
        disabled ? "opacity-50" : ""
      } ${className ?? layout}`}
    >
      {shiny && !inactive ? <Shine /> : null}
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : leading ? (
        leading
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={ui(20)} color={fg} />
      ) : null}
      <Text className={`text-button font-bold ${look.text}`}>{label}</Text>
    </Pressable>
  );
}
