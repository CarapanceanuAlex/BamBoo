import "../../global.css";

import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider as NavigationThemeProvider,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import { Platform, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Auth0Provider } from "react-native-auth0";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import { userMessage } from "../api";
import { useNativePageViews } from "../analytics";
import { BambooCanopy, SumiBackdrop, TopFade } from "../components/Decor";
import { CurrencyBurst } from "../components/CurrencyBurst";
import { LeafGust } from "../components/LeafGust";
import { NotificationBanner } from "../components/NotificationBanner";
import { PushedScene, useSceneTop } from "../components/PushedScene";
import { Button } from "../components/Button";
import { ErrorState } from "../components/ErrorState";
import { FieldError } from "../components/FieldError";
import { LoadingState } from "../components/LoadingState";
import { MatchesProvider } from "../state/matches";
import { NotificationsProvider } from "../state/notifications";
import { MoodProvider } from "../state/mood";
import { PaymentsProvider } from "../state/payments";
import { OnboardingProvider } from "../state/onboarding";
import { SessionProvider, useEntry, useSession } from "../state/session";
import { SettingsProvider } from "../state/settings";
import { StatusProvider } from "../state/status";
import { SubscriptionProvider } from "../state/subscription";
import { WalletProvider } from "../state/wallet";
import { SwipeRequestProvider } from "../state/swipeRequest";
import { ThemeProvider, useAppTheme } from "../theme";

// Read statically so Expo can inline them at build time.
const auth0Domain = process.env.EXPO_PUBLIC_AUTH0_DOMAIN;
const auth0ClientId = process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID;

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

// Web only (react-native-auth0 passes them to auth0-spa-js; its prop type omits them): keep tokens across
// reloads and renew with the refresh token, so a reload never waits on Auth0's hidden iframe (slow, and
// blocked by Firefox's cookie rules).
const webSessionOptions = {
  cacheLocation: "localstorage",
  useRefreshTokens: true,
  useRefreshTokensFallback: false,
} as const;

// Sheet-like screens rise from the bottom (web: PushedScene's motion; native: the stack animation).
const sheetRoutes = new Set([
  "paywall",
  "payment-success",
  "downgrade",
  "likes",
  "report",
]);
const sheetOptions = { animation: "slide_from_bottom" } as const;
// New post: web grows it out of the nav "+" (PushedScene "grow"); phones use the same slide from the bottom, and on iOS
// it takes 380ms (`animationDuration` is iOS-only; its default is 500). The normal back swipe still applies.
const newPostOptions = {
  animation: "slide_from_bottom",
  animationDuration: 380,
} as const;
// Web: pages that grow out of the nav "+" instead of rising.
const growRoutes = new Set(["new-post"]);
// Pushed pages that scroll under the faded top strip and reserve it themselves (`useScrollUnderTop`).
const scrollUnderRoutes = new Set([
  "profile-setup",
  "profile",
  // SettingsScreen pages.
  "paywall",
  "likes",
  "earnings",
  "new-post",
  "settings/account",
  "settings/subscription",
  "settings/preferences",
  "settings/notifications",
  "settings/privacy",
  "settings/blocked",
]);

export default function RootLayout() {
  return (
    // Gesture Handler needs a root view for the swipe deck's pan gestures.
    <GestureHandlerRootView style={rootStyle}>
      <SafeAreaProvider>
        <ThemeProvider>
          {auth0Domain && auth0ClientId ? (
            <Auth0Provider
              domain={auth0Domain}
              clientId={auth0ClientId}
              {...webSessionOptions}
            >
              <SessionProvider>
                <OnboardingProvider>
                  <SettingsProvider>
                    <WalletProvider>
                      <SubscriptionProvider>
                        <PaymentsProvider>
                          <MatchesProvider>
                            <MoodProvider>
                              <StatusProvider>
                                <NotificationsProvider>
                                  <SwipeRequestProvider>
                                    <AppShell />
                                  </SwipeRequestProvider>
                                </NotificationsProvider>
                              </StatusProvider>
                            </MoodProvider>
                          </MatchesProvider>
                        </PaymentsProvider>
                      </SubscriptionProvider>
                    </WalletProvider>
                  </SettingsProvider>
                </OnboardingProvider>
              </SessionProvider>
            </Auth0Provider>
          ) : (
            <View className="flex-1 justify-center bg-background">
              <ErrorState
                title="Auth0 is not configured"
                message="Set EXPO_PUBLIC_AUTH0_DOMAIN and EXPO_PUBLIC_AUTH0_CLIENT_ID in expo/.env.local."
              />
            </View>
          )}
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

// Landing and tabs: transparent, so the shell backdrop shows through. Tabs reserve the top strip themselves
// (the tab navigator clips its scenes, so a page can only run under the faded strip if it starts at the top).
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
      <View className="flex-1" style={{ paddingTop: canopy ? 0 : sceneTop }}>
        {children}
      </View>
      {canopy && <TopFade />}
      {canopy && <BambooCanopy />}
    </View>
  );
}

// The profile could not be loaded while the Auth0 session is live: retry, or log out.
function SessionError() {
  const { retry, logOut } = useSession();
  const [logoutError, setLogoutError] = useState("");
  return (
    <View className="absolute inset-0 justify-center gap-3 bg-background px-6">
      <ErrorState message="Your profile could not be loaded." onRetry={retry} />
      <Button
        variant="secondary"
        icon="logout"
        label="Log out"
        onPress={() => logOut().catch((e) => setLogoutError(userMessage(e)))}
      />
      {logoutError ? <FieldError>{logoutError}</FieldError> : null}
    </View>
  );
}

function AppShell() {
  const { isDark } = useAppTheme();
  useNativePageViews();
  const { status } = useSession();
  const { signedIn, ready, restoring } = useEntry();

  return (
    <View className="w-full max-w-[448px] flex-1 self-center overflow-hidden bg-background">
      <StatusBar style={isDark ? "light" : "dark"} />
      <SumiBackdrop />
      {/* No top edge: each scene reserves the status bar itself (see PushedScene). */}
      <LeafGust>
        <CurrencyBurst>
          <SafeAreaView style={safeContentStyle} edges={["left", "right"]}>
            <NavigationThemeProvider
              value={isDark ? darkNavigationTheme : lightNavigationTheme}
            >
              {/* The Stack stays mounted while loading, so the landing keeps its state across a login. */}
              <Stack
                screenLayout={({ route, children }) =>
                  route.name === "index" || route.name === "(tabs)" ? (
                    <RootScene canopy={route.name === "(tabs)"}>
                      {children}
                    </RootScene>
                  ) : (
                    <PushedScene
                      motion={
                        growRoutes.has(route.name)
                          ? "grow"
                          : sheetRoutes.has(route.name)
                            ? "sheet"
                            : "push"
                      }
                      dimmed={route.name === "chat/[id]"}
                      canopy={route.name !== "chat/[id]"}

                      padTop={!scrollUnderRoutes.has(route.name)}
                    >
                      {children}
                    </PushedScene>
                  )
                }
                screenOptions={{
                  headerShown: false,
                  contentStyle: { backgroundColor: "transparent" },
                  // Pages push in from the right on both phones (iOS does by default; Android's default is a fade),
                  // like Instagram and Tinder. Web animates in PushedScene instead.
                  animation:
                    Platform.OS === "android" ? "slide_from_right" : "default",
                }}
              >
                <Stack.Screen name="index" options={{ animation: "fade" }} />
                <Stack.Screen name="onboarding" />
                {/* Guards: logging out (or no profile yet) removes these routes and sends the user back to the landing. */}
                <Stack.Protected guard={signedIn || restoring}>
                  <Stack.Screen name="profile-setup" />
                </Stack.Protected>
                <Stack.Protected guard={ready || restoring}>
                  <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
                  <Stack.Screen name="chat/[id]" />
                  <Stack.Screen name="profile" />
                  <Stack.Screen name="paywall" options={sheetOptions} />
                  <Stack.Screen name="payment-success" options={sheetOptions} />
                  <Stack.Screen name="downgrade" options={sheetOptions} />
                  <Stack.Screen name="likes" options={sheetOptions} />
                  <Stack.Screen name="new-post" options={newPostOptions} />
                  <Stack.Screen name="report" options={sheetOptions} />
                  <Stack.Screen name="earnings" />
                  <Stack.Screen name="settings/account" />
                  <Stack.Screen name="settings/subscription" />
                  <Stack.Screen name="settings/preferences" />
                  <Stack.Screen name="settings/notifications" />
                  <Stack.Screen name="settings/privacy" />
                  <Stack.Screen name="settings/blocked" />
                </Stack.Protected>
              </Stack>
              {status === "loading" ? (
                <View className="absolute inset-0 bg-background">
                  <LoadingState />
                </View>
              ) : status === "error" ? (
                <SessionError />
              ) : null}
            </NavigationThemeProvider>
          </SafeAreaView>
        </CurrencyBurst>
        {/* Inside LeafGust, so a swipe that sends it away blows leaves too. */}
        <NotificationBanner />
      </LeafGust>
    </View>
  );
}
