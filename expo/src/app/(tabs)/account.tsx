import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, View } from "react-native";

import { InkSeal } from "../../components/Decor";
import { useAppTheme } from "../../theme";
import type { ThemeMode } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const sectionShadow = {
  shadowOpacity: 0.1,
  shadowRadius: 9,
  shadowOffset: { width: 0, height: 5 },
  elevation: 2,
} as const;

const themeOptions: {
  mode: ThemeMode;
  label: string;
  icon: "theme-light-dark" | "white-balance-sunny" | "moon-waning-crescent";
}[] = [
  { mode: "system", label: "System", icon: "theme-light-dark" },
  { mode: "light", label: "Light", icon: "white-balance-sunny" },
  { mode: "dark", label: "Dark", icon: "moon-waning-crescent" },
];

export default function AccountScreen() {
  const { colors, themeMode, setThemeMode } = useAppTheme();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-6 gap-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
    >
      <View>
        <View className="mt-3 h-11 flex-row items-center justify-center gap-3">
          <InkSeal glyph="恋" />
          <Text
            accessibilityRole="header"
            className="flex-1 text-center text-[29px] font-extrabold text-ink"
          >
            Account
          </Text>
          <InkSeal glyph="恋" />
        </View>
        <Text className="mt-[3px] text-center text-[12px] text-muted">
          Account profiles are not connected yet.
        </Text>
      </View>

      <View
        className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
        style={[sectionShadow, { shadowColor: colors.shadow }]}
      >
        <Text className="text-[18px] font-extrabold text-ink">Profile</Text>
        <Text className="text-[14px] leading-[21px] text-muted">
          Profile details and traits will appear here when profile data is
          available.
        </Text>
      </View>

      <View
        className="gap-3 rounded-[7px] border-2 border-primary bg-card p-[17px]"
        style={[sectionShadow, { shadowColor: colors.shadow }]}
      >
        <Text className="text-[18px] font-extrabold text-ink">Appearance</Text>
        <View accessibilityRole="radiogroup" className="flex-row gap-2">
          {themeOptions.map((option) => {
            const selected = themeMode === option.mode;
            return (
              <Pressable
                key={option.mode}
                accessibilityRole="radio"
                accessibilityLabel={option.label}
                accessibilityState={{ checked: selected }}
                onPress={() => setThemeMode(option.mode)}
                className={`min-h-[44px] flex-1 flex-row items-center justify-center gap-[6px] rounded-md border border-primary px-2 active:opacity-80 ${selected ? "bg-primary" : ""}`}
              >
                <MaterialCommunityIcons
                  name={option.icon}
                  size={18}
                  color={selected ? colors.onPrimary : colors.primary}
                />
                <Text
                  className={`text-[13px] font-bold ${selected ? "text-on-primary" : "text-primary"}`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </ScrollView>
  );
}
