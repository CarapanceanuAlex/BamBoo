import { useRouter } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "./Button";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";

// Shell of the pushed settings screens: title, scrolling body, Back (no bottom nav here).
export function SettingsScreen({
  title,
  status = "ready",
  onRetry,
  children,
}: {
  title: string;
  // Anything but "ready" shows a loading or error state in place of the children.
  status?: "loading" | "error" | "ready";
  onRetry?: () => void;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <View className="mt-3 h-11 flex-row items-center">
        <Text
          accessibilityRole="header"
          className="text-[29px] font-extrabold text-ink"
        >
          {title}
        </Text>
      </View>
      <ScrollView
        className="flex-1"
        contentContainerClassName="gap-4 py-4"
        keyboardShouldPersistTaps="handled"
      >
        {status === "loading" ? (
          <LoadingState className="p-7" />
        ) : status === "error" ? (
          <ErrorState
            message="Your settings could not be loaded."
            onRetry={onRetry}
          />
        ) : (
          children
        )}
      </ScrollView>
      <Button
        variant="secondary"
        label="Back"
        // Deep links have no history, so fall back to the account tab.
        onPress={() =>
          router.canGoBack() ? router.back() : router.replace("/account")
        }
        className="min-h-[52px] flex-row items-center justify-center gap-2 py-4"
      />
    </View>
  );
}
