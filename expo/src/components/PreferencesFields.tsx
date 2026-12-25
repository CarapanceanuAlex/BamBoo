import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";

import { ageBounds, distanceStepKm, maxDistanceBoundKm } from "../filters";
import { MAX_INTERESTS } from "../interests";
import { useAppTheme } from "../theme";
import type { DiscoveryPreferences } from "../types";
import { InterestPicker } from "./InterestPicker";

function Stepper({
  label,
  valueLabel,
  onDecrease,
  onIncrease,
}: {
  label: string;
  valueLabel: string;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  const { colors } = useAppTheme();
  const button =
    "h-11 w-11 items-center justify-center rounded-full border-2 border-primary active:opacity-80";
  return (
    <View className="flex-row items-center justify-between">
      <Text className="text-body text-ink">{label}</Text>
      <View className="flex-row items-center gap-3">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decrease ${label}`}
          onPress={onDecrease}
          className={button}
        >
          <MaterialCommunityIcons
            name="minus"
            size={20}
            color={colors.primary}
          />
        </Pressable>
        <Text className="min-w-[56px] text-center text-button font-bold text-ink">
          {valueLabel}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Increase ${label}`}
          onPress={onIncrease}
          className={button}
        >
          <MaterialCommunityIcons
            name="plus"
            size={20}
            color={colors.primary}
          />
        </Pressable>
      </View>
    </View>
  );
}

const sectionTitle = "mb-2 text-label font-bold text-muted";

// Age, distance and interests; shared by Discover's filter sheet and the Discovery preferences screen.
export function PreferencesFields({
  value,
  onChange: change,
}: {
  value: DiscoveryPreferences;
  onChange: (patch: Partial<DiscoveryPreferences>) => void;
}) {
  const { maxDistanceKm } = value;
  return (
    <View className="gap-5">
      <View className="gap-2">
        <Text className={sectionTitle}>Age</Text>
        <Stepper
          label="Min age"
          valueLabel={`${value.minAge}`}
          onDecrease={() =>
            change({ minAge: Math.max(ageBounds.min, value.minAge - 1) })
          }
          onIncrease={() =>
            change({ minAge: Math.min(value.maxAge, value.minAge + 1) })
          }
        />
        <Stepper
          label="Max age"
          valueLabel={`${value.maxAge}`}
          onDecrease={() =>
            change({ maxAge: Math.max(value.minAge, value.maxAge - 1) })
          }
          onIncrease={() =>
            change({ maxAge: Math.min(ageBounds.max, value.maxAge + 1) })
          }
        />
      </View>
      <View>
        <Text className={sectionTitle}>Distance</Text>
        <Stepper
          label="Max distance"
          valueLabel={maxDistanceKm === null ? "Any" : `${maxDistanceKm} km`}
          onDecrease={() =>
            change({
              maxDistanceKm:
                maxDistanceKm === null
                  ? maxDistanceBoundKm
                  : Math.max(distanceStepKm, maxDistanceKm - distanceStepKm),
            })
          }
          onIncrease={() =>
            change({
              maxDistanceKm:
                maxDistanceKm === null ||
                maxDistanceKm + distanceStepKm > maxDistanceBoundKm
                  ? null
                  : maxDistanceKm + distanceStepKm,
            })
          }
        />
      </View>
      <View>
        <Text className={sectionTitle}>Interests</Text>
        <InterestPicker
          selected={value.interests}
          max={MAX_INTERESTS}
          onChange={(next) => change({ interests: next })}
        />
      </View>
    </View>
  );
}
