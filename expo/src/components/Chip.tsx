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
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: "radio" | "checkbox";
  icon?: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      className={`min-h-[44px] flex-row items-center justify-center gap-1 rounded-full border-2 border-primary px-4 active:opacity-80 ${selected ? "bg-primary" : "bg-card"} ${disabled ? "opacity-40" : ""}`}
    >
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={16}
          color={selected ? colors.onPrimary : colors.primary}
        />
      ) : null}
      <Text
        className={`text-[14px] font-bold ${selected ? "text-on-primary" : "text-primary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
