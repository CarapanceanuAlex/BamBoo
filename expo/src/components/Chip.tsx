import { Pressable, Text } from "react-native";

export function Chip({
  label,
  selected,
  onPress,
  role,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: "radio" | "checkbox";
}) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      className={`min-h-[44px] justify-center rounded-full border-2 border-primary px-4 active:opacity-80 ${selected ? "bg-primary" : "bg-card"}`}
    >
      <Text
        className={`text-[14px] font-bold ${selected ? "text-on-primary" : "text-primary"}`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
