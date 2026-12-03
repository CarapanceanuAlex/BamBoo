import "../../global.css";

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
  usePathname,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import {
  SafeAreaProvider,
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import {
  BambooCanopy,
  decorativeA11y,
  SumiBackdrop,
} from "../components/Decor";
import { PushedScene, shellTopSpacer } from "../components/PushedScene";
import { MatchesProvider } from "../state/matches";
import { ThemeProvider, useAppTheme } from "../theme";

const rootStyle = { flex: 1 } as const;

// SafeAreaView is third-party and does not take className.
const safeContentStyle = { flex: 1 } as const;

// React Navigation paints its own grey background; make it transparent so the backdrop shows.
const withTransparentBackground = (theme: typeof DefaultTheme) => ({
  ...theme,
  colors: { ...theme.colors, background: "transparent" },
});
const lightNavigationTheme = withTransparentBackground(DefaultTheme);
const darkNavigationTheme = withTransparentBackground(DarkTheme);

export default function RootLayout() {
  return (
    // Gesture Handler needs a root view for the swipe deck's pan gestures.
    <GestureHandlerRootView style={rootStyle}>
      <SafeAreaProvider>
        <ThemeProvider>
          <MatchesProvider>
            <AppShell />
          </MatchesProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppShell() {
  const pathname = usePathname();
  const { isDark } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isChat = pathname.startsWith("/chat/");
  const showCanopy = pathname !== "/" && !isChat;

  return (
    <View className="w-full max-w-[448px] flex-1 self-center overflow-hidden bg-background">
      <StatusBar style={isDark ? "light" : "dark"} />
      <SumiBackdrop />
      {showCanopy && <BambooCanopy />}
      {/* Chat dims its backdrop; dim the shell strip above the scene too, or it shows as a band. */}
      {isChat && (
        <View
          pointerEvents="none"
          {...decorativeA11y}
          className="absolute inset-x-0 top-0 bg-background opacity-75"
          style={{ height: insets.top + shellTopSpacer }}
        />
      )}
      <SafeAreaView style={safeContentStyle} edges={["top", "left", "right"]}>
        <View style={{ height: shellTopSpacer }} />
        <NavigationThemeProvider
          value={isDark ? darkNavigationTheme : lightNavigationTheme}
        >
          <Stack
            screenLayout={({ route, children }) =>
              route.name === "index" || route.name === "(tabs)" ? (
                children
              ) : (
                <PushedScene>{children}</PushedScene>
              )
            }
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: "transparent" },
            }}
          >
            <Stack.Screen name="index" options={{ animation: "fade" }} />
            <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
          </Stack>
        </NavigationThemeProvider>
      </SafeAreaView>
    </View>
  );
}
