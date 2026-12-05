import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";

import { userMessage } from "../api";
import { BambooFrame } from "../components/Decor";
import { FieldError } from "../components/FieldError";
import { useEntry, useSession } from "../state/session";
import { shadowStyle, useAppTheme } from "../theme";

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const buttonShadow = { y: 4, blur: 10, opacity: 0.15 };

export default function HomeScreen() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const { logIn } = useSession();
  const { destination } = useEntry();
  const [error, setError] = useState("");
  // Set on tap: only a user who asked to enter is moved on, not one who just restored a session.
  const [entering, setEntering] = useState(false);

  // replace: the landing is not a place to come back to; tabs are the app root.
  useEffect(() => {
    if (entering && destination !== "login") router.replace(destination);
  }, [entering, destination, router]);

  const start = async () => {
    if (destination !== "login") {
      router.replace(destination);
      return;
    }
    setError("");
    setEntering(true);
    try {
      await logIn();
    } catch (e) {
      setEntering(false);
      setError(userMessage(e));
    }
  };

  return (
    <View className="flex-1">
      <View className="flex-1 items-center justify-center gap-[54px] p-12">
        <BambooFrame className="my-6 h-[270px] w-[270px]">
          <View className="h-[258px] w-full items-center justify-center rounded-[7px] bg-card p-6">
            <Image
              accessibilityLabel="BamBoo logo"
              // The ink logo vanishes on the dark card, so dark mode uses the light one.
              source={
                isDark
                  ? require("../../../assets/bamboo-light-logo.png")
                  : require("../../../assets/bamboo-logo.png")
              }
              style={{ width: "100%", height: "100%" }}
              resizeMode="contain"
            />
          </View>
        </BambooFrame>
        {/* Not Link asChild: on web NativeWind merges className + style into an array, which Link rejects. */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Get swiping"
          className="min-h-[48px] min-w-[190px] flex-row items-center justify-center gap-[10px] rounded-lg bg-primary py-[13px]"
          style={{ boxShadow: shadowStyle(colors.shadow, buttonShadow) }}
          onPress={start}
        >
          <Text className="text-[15px] font-bold lowercase text-on-primary">
            get swiping
          </Text>
          <MaterialCommunityIcons
            name="arrow-right"
            size={18}
            color={colors.onPrimary}
          />
        </TouchableOpacity>
        {error ? <FieldError>{error}</FieldError> : null}
      </View>
    </View>
  );
}
