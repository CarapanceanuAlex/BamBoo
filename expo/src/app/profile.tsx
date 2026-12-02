import { useRouter } from "expo-router";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { EmptyState } from "../components/EmptyState";

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // Deep links have no history, so fall back to the discover tab.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/discover");

  return (
    // No bottom nav here, so only the safe area is reserved.
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <View className="mt-3 h-11 flex-row items-center justify-center">
        <Text
          accessibilityRole="header"
          className="text-center text-[29px] font-extrabold text-ink"
        >
          Profile
        </Text>
      </View>
      <EmptyState
        className="mt-5 rounded-[7px] p-7"
        title="No profile selected"
        message="Profile details will appear here when profile data is connected."
      />
      <Button
        label="Back to Discover"
        onPress={goBack}
        className="mt-[22px] min-h-[52px] flex-row items-center justify-center gap-2 py-4"
      />
    </View>
  );
}
