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
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { BambooCanopy, SumiBackdrop } from "../components/Decor";
import { PushedScene, shellTopSpacer } from "../components/PushedScene";
import { ThemeProvider, useAppTheme } from "../theme";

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
    <SafeAreaProvider>
      <ThemeProvider>
        <AppShell />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function AppShell() {
  const pathname = usePathname();
  const { isDark } = useAppTheme();
  const showCanopy = pathname !== "/" && !pathname.startsWith("/chat/");

  return (
    <View className="w-full max-w-[448px] flex-1 self-center overflow-hidden bg-background">
      <StatusBar style={isDark ? "light" : "dark"} />
      <SumiBackdrop />
      {showCanopy && <BambooCanopy />}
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
