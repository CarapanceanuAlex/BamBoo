import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text } from "react-native";

import { useAppTheme } from "../theme";

// A tappable row with an icon and a chevron, for lists of settings.
export function MenuRow({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  const tint = danger ? colors.danger : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      className="min-h-[48px] flex-row items-center gap-3 active:opacity-80"
    >
      <MaterialCommunityIcons name={icon} size={ui(22)} color={tint} />
      <Text
        className={`flex-1 text-button font-bold ${danger ? "text-danger" : "text-ink"}`}
      >
        {label}
      </Text>
      <MaterialCommunityIcons
        name="chevron-right"
        size={ui(22)}
        color={colors.muted}
      />
    </Pressable>
  );
}
