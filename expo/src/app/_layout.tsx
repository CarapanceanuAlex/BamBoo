import "../../global.css";

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { useNativePageViews } from "../analytics";
import { BambooCanopy, SumiBackdrop } from "../components/Decor";
import { PushedScene, useSceneTop } from "../components/PushedScene";
import { MatchesProvider } from "../state/matches";
import { StatusProvider } from "../state/status";
import { SwipeRequestProvider } from "../state/swipeRequest";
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
            <StatusProvider>
              <SwipeRequestProvider>
                <AppShell />
              </SwipeRequestProvider>
            </StatusProvider>
          </MatchesProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Landing and tabs: transparent, so the shell backdrop shows through.
function RootScene({
  children,
  canopy,
}: {
  children: React.ReactNode;
  canopy: boolean;
}) {
  const sceneTop = useSceneTop();
  return (
    <View className="flex-1">
      <View className="flex-1" style={{ paddingTop: sceneTop }}>
        {children}
      </View>
      {canopy && <BambooCanopy />}
    </View>
  );
}

function AppShell() {
  const { isDark } = useAppTheme();
  useNativePageViews();

  return (
    <View className="w-full max-w-[448px] flex-1 self-center overflow-hidden bg-background">
      <StatusBar style={isDark ? "light" : "dark"} />
      <SumiBackdrop />
      {/* No top edge: each scene reserves the status bar itself (see PushedScene). */}
      <SafeAreaView style={safeContentStyle} edges={["left", "right"]}>
        <NavigationThemeProvider
          value={isDark ? darkNavigationTheme : lightNavigationTheme}
        >
          <Stack
            screenLayout={({ route, children }) =>
              route.name === "index" || route.name === "(tabs)" ? (
                <RootScene canopy={route.name === "(tabs)"}>
                  {children}
                </RootScene>
              ) : (
                <PushedScene
                  dimmed={route.name === "chat/[id]"}
                  canopy={route.name !== "chat/[id]"}
                >
                  {children}
                </PushedScene>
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
