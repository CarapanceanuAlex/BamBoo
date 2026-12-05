import { Switch, Text, View } from "react-native";

import { useAppTheme } from "../theme";

export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
}) {
  const { colors } = useAppTheme();
  return (
    <View className="min-h-11 flex-row items-center gap-3">
      <View className="min-w-0 flex-1">
        <Text className="text-button font-bold text-ink">{label}</Text>
        {description ? (
          <Text className="text-caption text-muted">{description}</Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        ios_backgroundColor={colors.border}
        // The thumb contrasts with its track in both palettes: onPrimary on the primary track, muted on the border track.
        thumbColor={value ? colors.onPrimary : colors.muted}
      />
    </View>
  );
}
