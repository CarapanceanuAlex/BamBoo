import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { shadowStyle, useAppTheme } from "../theme";
import { BambooTabStripe } from "./Decor";
import { Shine } from "./Shine";

const tabs = [
  {
    key: "discover",
    label: "Discover",
    icon: "compass-outline",
  },
  { key: "matches", label: "Matches", icon: "heart-outline" },
  { key: "mood", label: "Mood", icon: "fire" },
  { key: "shop", label: "Shop", icon: "storefront-outline" },
  {
    key: "account",
    label: "Account",
    icon: "account-outline",
  },
] as const;

// Shadows stay on style: no Tailwind class maps to this exact shadow.
const tabButtonsShadow = { y: -4, blur: 12, opacity: 0.12 };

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
  const { colors, ui } = useAppTheme();
  const router = useRouter();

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
          { boxShadow: shadowStyle(colors.shadow, tabButtonsShadow) },
        ]}
      >
        {tabs.map((tab) => {
          const isActive = activeKey === tab.key;
          // On BamBOOning its button becomes the TikTok-style "+" that opens New post; it stays the Mood tab for screen readers.
          if (isActive && tab.key === "mood") {
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityLabel="Mood, new post"
                accessibilityHint="Opens New post"
                accessibilityState={{ selected: true }}
                onPress={() => router.push("/new-post")}
                className="h-[54px] min-w-0 flex-1 items-center justify-center active:opacity-80"
              >
                {/* A raised, glowing circle with a gold ring and the purchase-button shine, so it reads as the main action. */}
                <View
                  className="items-center justify-center rounded-full border-[3px] border-gold bg-primary"
                  style={{
                    width: ui(60),
                    height: ui(60),
                    transform: [{ translateY: -ui(14) }],
                    boxShadow: shadowStyle(colors.primary, {
                      y: 4,
                      blur: 16,
                      opacity: 0.55,
                    }),
                  }}
                >
                  <Shine />
                  <MaterialCommunityIcons
                    name="plus-thick"
                    size={ui(30)}
                    color={colors.onPrimary}
                  />
                </View>
              </Pressable>
            );
          }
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
                size={ui(21)}
                color={isActive ? colors.primary : colors.muted}
              />
              <Text
                className={`text-meta font-bold ${isActive ? "text-primary" : "text-muted"}`}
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
