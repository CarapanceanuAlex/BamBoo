import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";

import { userMessage } from "../api";
import { Button } from "../components/Button";
import { FieldError } from "../components/FieldError";
import { useOnboarding } from "../state/onboarding";
import { useEntry, useSession } from "../state/session";
import { useAppTheme } from "../theme";

// The welcome screen: first-time visitors see the intro slides first.
export default function HomeScreen() {
  const router = useRouter();
  const { isDark, ui } = useAppTheme();
  const { logIn, status } = useSession();
  const { destination } = useEntry();
  const { seen } = useOnboarding();
  const [error, setError] = useState("");
  const [logoSide, setLogoSide] = useState(0);
  // Set on tap: only a user who asked to enter is moved on, not one who just restored a session.
  const [entering, setEntering] = useState(false);

  // replace: the landing is not a place to come back to; tabs are the app root.
  useEffect(() => {
    if (entering && destination !== "login") router.replace(destination);
  }, [entering, destination, router]);

  // The slides are for signed-out first launches; a restored session skips them.
  useEffect(() => {
    if (seen === false && status === "signedOut") router.replace("/onboarding");
  }, [seen, status, router]);

  const start = async (signUp: boolean) => {
    // "Log in" always opens the demo account, even over a remembered Auth0 session (temporary).
    if (signUp && destination !== "login") {
      router.replace(destination);
      return;
    }
    setError("");
    setEntering(true);
    try {
      // A cancelled login leaves the user here, free to tap again.
      if (!(await logIn({ signUp }))) setEntering(false);
    } catch (e) {
      setEntering(false);
      setError(userMessage(e));
    }
  };

  // Wait for the saved flag, so a first launch never flashes this screen before the slides.
  if (seen === null || (seen === false && status !== "signedIn")) return null;

  return (
    <View className="flex-1">
      <View className="flex-1 items-center justify-center gap-6 px-12 py-6">
        {/* The logo takes the space the text and buttons leave, so the page never scrolls or needs zooming out. */}
        <View
          className="w-full flex-1 items-center justify-center"
          style={{ minHeight: 0 }}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            setLogoSide(Math.min(width, height, ui(300)));
          }}
        >
          <Image
            accessibilityLabel="BamBoo logo"
            // On the backdrop itself: the ink logo in light mode, the light one on the dark backdrop.
            source={
              isDark
                ? require("../../../assets/bamboo-light-logo.png")
                : require("../../../assets/bamboo-logo.png")
            }
            style={{ width: logoSide, height: logoSide }}
            resizeMode="contain"
          />
        </View>
        <Text className="text-center text-button font-bold text-ink">
          Swipe, match and chat with pandas who love bamboo as much as you do.
        </Text>
        <View className="w-full gap-3">
          <Button label="Create account" onPress={() => start(true)} />
          <Button
            variant="secondary"
            label="Log in"
            onPress={() => start(false)}
          />
        </View>
        {error ? <FieldError>{error}</FieldError> : null}
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="How it works"
          onPress={() => router.push("/onboarding")}
          className="min-h-11 justify-center px-3 active:opacity-80"
        >
          <Text className="text-label font-bold text-primary underline">
            How it works
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
