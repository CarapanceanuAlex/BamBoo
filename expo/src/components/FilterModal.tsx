import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import {
  ageBounds,
  allInterests,
  defaultFilters,
  distanceStepKm,
  maxDistanceBoundKm,
  type DiscoverFilters,
} from "../filters";
import { useAppTheme } from "../theme";
import { AppModal } from "./AppModal";
import { Chip } from "./Chip";

type FilterModalProps = {
  visible: boolean;
  filters: DiscoverFilters;
  onClose: () => void;
  onApply: (filters: DiscoverFilters) => void;
};

const speciesOptions = [
  { value: "both", label: "Both" },
  { value: "giant", label: "Giant" },
  { value: "red", label: "Red" },
] as const;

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
      <Text className="text-[15px] text-ink">{label}</Text>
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
        <Text className="min-w-[56px] text-center text-[16px] font-bold text-ink">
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

const sectionTitle = "mb-2 text-[14px] font-bold text-muted";

export function FilterModal({
  visible,
  filters,
  onClose,
  onApply,
}: FilterModalProps) {
  // Edits stay in a draft until Apply, so closing the sheet discards them.
  const [draft, setDraft] = useState(filters);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(filters);
  }

  const update = (patch: Partial<DiscoverFilters>) =>
    setDraft((d) => ({ ...d, ...patch }));
  const { maxDistanceKm } = draft;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      title="Filters"
      primaryAction={{ label: "Apply", onPress: () => onApply(draft) }}
      secondaryAction={{
        label: "Reset",
        onPress: () => setDraft(defaultFilters),
      }}
    >
      <ScrollView style={{ maxHeight: 380 }}>
        <View className="gap-5">
          <View>
            <Text className={sectionTitle}>Species</Text>
            <View accessibilityRole="radiogroup" className="flex-row gap-2">
              {speciesOptions.map((o) => (
                <Chip
                  key={o.value}
                  role="radio"
                  label={o.label}
                  selected={draft.species === o.value}
                  onPress={() => update({ species: o.value })}
                />
              ))}
            </View>
          </View>
          <View className="gap-2">
            <Text className={sectionTitle}>Age</Text>
            <Stepper
              label="Min age"
              valueLabel={`${draft.minAge}`}
              onDecrease={() =>
                update({ minAge: Math.max(ageBounds.min, draft.minAge - 1) })
              }
              onIncrease={() =>
                update({ minAge: Math.min(draft.maxAge, draft.minAge + 1) })
              }
            />
            <Stepper
              label="Max age"
              valueLabel={`${draft.maxAge}`}
              onDecrease={() =>
                update({ maxAge: Math.max(draft.minAge, draft.maxAge - 1) })
              }
              onIncrease={() =>
                update({ maxAge: Math.min(ageBounds.max, draft.maxAge + 1) })
              }
            />
          </View>
          <View>
            <Text className={sectionTitle}>Distance</Text>
            <Stepper
              label="Max distance"
              valueLabel={
                maxDistanceKm === null ? "Any" : `${maxDistanceKm} km`
              }
              onDecrease={() =>
                update({
                  maxDistanceKm:
                    maxDistanceKm === null
                      ? maxDistanceBoundKm
                      : Math.max(
                          distanceStepKm,
                          maxDistanceKm - distanceStepKm,
                        ),
                })
              }
              onIncrease={() =>
                update({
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
            <View className="flex-row flex-wrap gap-2">
              {allInterests.map((interest) => (
                <Chip
                  key={interest}
                  role="checkbox"
                  label={interest}
                  selected={draft.interests.includes(interest)}
                  onPress={() =>
                    update({
                      interests: draft.interests.includes(interest)
                        ? draft.interests.filter((i) => i !== interest)
                        : [...draft.interests, interest],
                    })
                  }
                />
              ))}
            </View>
          </View>
        </View>
      </ScrollView>
    </AppModal>
  );
}
