import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text } from "react-native";

import { useAppTheme } from "../theme";

export function Chip({
  label,
  selected,
  onPress,
  role,
  icon,
  disabled = false,
  accessibilityLabel,
  fill = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: "radio" | "checkbox";
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  disabled?: boolean;
  accessibilityLabel?: string;
  // Equal-width chips in a row (theme and mood pickers): share the row and use tighter padding so labels fit at 360px.
  fill?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[44px] flex-row items-center justify-center gap-1 rounded-full border-2 border-primary ${fill ? "flex-1 px-2" : "px-4"} active:opacity-80 ${selected ? "bg-primary" : "bg-card"} ${disabled ? "opacity-40" : ""}`}
    >
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={ui(16)}
          color={selected ? colors.onPrimary : colors.primary}
        />
      ) : null}
      <Text
        numberOfLines={1}
        className={`shrink text-label font-bold ${selected ? "text-on-primary" : "text-primary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
