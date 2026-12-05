import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { decorativeA11y } from "../../components/Decor";
import { EmptyState } from "../../components/EmptyState";
import { PandaRow } from "../../components/PandaRow";
import { withMyDistance } from "../../api";
import { getPandaById, moods } from "../../data";
import type { Panda } from "../../types";
import { useAppTheme } from "../../theme";
import { useMatches } from "../../state/matches";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function MoodScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const { blockedPandaIds } = useMatches();
  const [moodId, setMoodId] = useState(moods[0].id);
  const mood = moods.find((m) => m.id === moodId) ?? moods[0];
  const pandas = mood.pandaIds
    .map(getPandaById)
    .filter((p): p is Panda => p !== undefined && !blockedPandaIds.has(p.id))
    .map(withMyDistance);

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-6"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      <View className="mt-3 flex-row items-center justify-center gap-2">
        <MaterialCommunityIcons
          name="eye-off-outline"
          size={17}
          color={colors.muted}
          {...decorativeA11y}
        />
        <Text className="shrink text-[12px] text-muted">
          For panda eyes only. Humans, look away.
        </Text>
      </View>

      <View
        className="mb-6 mt-[17px] flex-row items-center gap-3"
        {...decorativeA11y}
      >
        <View className="h-px flex-1 bg-primary opacity-40" />
        <Text className="text-[14px] text-primary">福</Text>
        <View className="h-px flex-1 bg-primary opacity-40" />
      </View>

      <View accessibilityRole="radiogroup" className="flex-row gap-2">
        {moods.map((m) => {
          const selected = m.id === moodId;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${m.name} mood`}
              onPress={() => setMoodId(m.id)}
              className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-[6px] rounded-full border-2 border-primary px-2 active:opacity-80 ${
                selected ? "bg-primary" : "bg-card"
              }`}
            >
              <Text
                {...decorativeA11y}
                className={`text-[15px] ${selected ? "text-on-primary" : "text-primary"}`}
              >
                {m.glyph}
              </Text>
              <Text
                className={`text-[14px] font-bold ${selected ? "text-on-primary" : "text-primary"}`}
              >
                {m.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <Text className="mb-4 mt-3 text-center text-[13px] text-muted">
        {mood.description}
      </Text>

      {pandas.length === 0 ? (
        <EmptyState
          emoji="expressionless"
          title="Nothing here yet"
          message={`No pandas are feeling ${mood.name.toLowerCase()} right now.`}
        />
      ) : (
        <View className="gap-3">
          {pandas.map((panda) => (
            <PandaRow
              key={panda.id}
              panda={panda}
              onPress={() =>
                router.push({ pathname: "/profile", params: { id: panda.id } })
              }
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
