import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { Image, Text, TouchableOpacity, View } from "react-native";

import { BambooFrame } from "../components/Decor";
import { useAppTheme } from "../theme";

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const buttonShadow = {
  shadowOpacity: 0.15,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
} as const;

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();

  return (
    <View className="flex-1">
      <View className="flex-1 items-center justify-center gap-[54px] p-12">
        <BambooFrame className="my-6 h-[270px] w-[270px]">
          <View className="h-[258px] w-full items-center justify-center rounded-[7px] bg-card p-6">
            <Image
              accessibilityLabel="BamBoo logo"
              source={require("../../../assets/bamboo-logo.png")}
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
          style={{ ...buttonShadow, shadowColor: colors.shadow }}
          // replace: tabs are the app root, so back must not return to the landing.
          onPress={() => router.replace("/discover")}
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
      </View>
    </View>
  );
}
