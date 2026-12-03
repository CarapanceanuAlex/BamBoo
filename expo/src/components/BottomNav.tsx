import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../theme";
import { BambooTabStripe } from "./Decor";

const tabs = [
  {
    key: "discover",
    label: "Discover",
    icon: "compass-outline",
  },
  { key: "matches", label: "Matches", icon: "heart-outline" },
  { key: "mood", label: "Mood", icon: "fire" },
  {
    key: "account",
    label: "Account",
    icon: "account-outline",
  },
] as const;

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const tabButtonsShadow = {
  shadowOpacity: 0.12,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: -4 },
  elevation: 12,
} as const;

// Height of the tab row itself, above the safe-area padding.
const navBaseHeight = 83;

// Safe-area padding under the tab row (at least 12 on devices without an inset).
function useNavSafeBottom() {
  return Math.max(useSafeAreaInsets().bottom, 12);
}

// Tab screens pad their bottom by this so content clears the absolutely positioned nav.
export function useBottomNavHeight() {
  return navBaseHeight + useNavSafeBottom();
}

export function BottomNav({ state, navigation }: BottomTabBarProps) {
  const navHeight = useBottomNavHeight();
  const safeBottom = useNavSafeBottom();
  const { colors } = useAppTheme();

  const activeKey = state.routes[state.index]?.name;

  return (
    <View
      className="absolute inset-x-0 bottom-0 z-10 border-t border-border bg-card"
      style={{ height: navHeight }}
    >
      <View
        accessibilityRole="tablist"
        className="absolute inset-x-0 flex-row items-center justify-around px-1 pt-2"
        style={[
          { bottom: safeBottom, height: navBaseHeight },
          tabButtonsShadow,
          { shadowColor: colors.shadow },
        ]}
      >
        {tabs.map((tab) => {
          const isActive = activeKey === tab.key;
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                const route = state.routes.find((r) => r.name === tab.key);
                if (!route) return;
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isActive && !event.defaultPrevented) {
                  navigation.navigate(route.name, route.params);
                }
              }}
              className={`h-[54px] min-w-0 flex-1 items-center justify-center gap-[3px] rounded-md active:opacity-80 ${isActive ? "bg-secondary" : ""}`}
            >
              <MaterialCommunityIcons
                name={tab.icon}
                size={21}
                color={isActive ? colors.primary : colors.muted}
              />
              <Text
                className={`text-[12px] font-bold ${isActive ? "text-primary" : "text-muted"}`}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <BambooTabStripe />
    </View>
  );
}
