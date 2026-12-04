import { useLocalSearchParams, useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";
import { PandaCard } from "../components/PandaCard";
import { getPandaById } from "../data";

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id?: string }>();
  // Params can arrive as string[] or be missing; normalise to one string.
  const pandaId = Array.isArray(params.id) ? params.id[0] : params.id;
  const panda = pandaId ? getPandaById(pandaId) : undefined;
  // Deep links have no history, so fall back to the discover tab.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/discover");

  return (
    // No bottom nav here, so only the safe area is reserved.
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <View className="mb-3 mt-3 h-11 flex-row items-center justify-center">
        <Text
          accessibilityRole="header"
          className="text-center text-[29px] font-extrabold text-ink"
        >
          {panda?.name ?? "Profile"}
        </Text>
      </View>
      {panda ? (
        // Scrolls so a long bio is never cut off.
        <ScrollView className="flex-1" contentContainerClassName="flex-grow">
          <PandaCard panda={panda} />
        </ScrollView>
      ) : (
        <EmptyState
          emoji="confused"
          title="Profile not found"
          message="This panda's profile is not available."
        />
      )}
      <Button
        label="Back"
        onPress={goBack}
        className="mt-4 min-h-[52px] flex-row items-center justify-center gap-2 py-4"
      />
    </View>
  );
}
