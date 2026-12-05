import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../theme";
import { ErrorState } from "./ErrorState";
import { LoadingState } from "./LoadingState";
import { useScrollUnderTop } from "./PushedScene";

// Shell of the pushed settings screens: back arrow + title at the top of a scrolling body. Its routes are in
// `scrollUnderRoutes` (app/_layout.tsx), so the scene leaves the top strip to this page.
export function SettingsScreen({
  title,
  status = "ready",
  onRetry,
  onBack,
  headerAction,
  children,
}: {
  title: string;
  // Anything but "ready" shows a loading or error state in place of the children.
  status?: "loading" | "error" | "ready";
  onRetry?: () => void;
  // Replaces the back arrow's default action.
  onBack?: () => void;
  // A text action on the right of the header (e.g. "Maybe later").
  headerAction?: { label: string; onPress: () => void };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollTop = useScrollUnderTop();
  const { colors, ui } = useAppTheme();
  // Deep links have no history, so fall back to the account tab.
  const goBack =
    onBack ??
    (() => (router.canGoBack() ? router.back() : router.replace("/account")));
  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      {/* The header scrolls with the page, so everything runs up under the faded top strip (see TopFade). */}
      <ScrollView
        {...scrollTop.scrollProps}
        className="flex-1"
        contentContainerClassName="gap-4 pb-4"
        contentContainerStyle={{ paddingTop: scrollTop.pad() }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="mt-3 h-11 flex-row items-center gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={goBack}
            className="-ml-2 h-11 w-11 items-center justify-center active:opacity-80"
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={ui(26)}
              color={colors.primary}
            />
          </Pressable>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className="flex-1 text-title font-extrabold text-ink"
          >
            {title}
          </Text>
          {headerAction ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={headerAction.label}
              onPress={headerAction.onPress}
              className="min-h-11 justify-center px-2 active:opacity-80"
            >
              <Text className="text-body font-bold text-primary">
                {headerAction.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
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
    </View>
  );
}
