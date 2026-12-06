import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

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
  { key: "bamboon", label: "Bamboon", icon: "plus-circle-outline" },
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
  const { colors } = useAppTheme();
  const router = useRouter();

  const activeKey = state.routes[state.index]?.name;

  return (
    <View
      className="absolute inset-x-0 bottom-0 z-10 border-t border-border bg-card"
      style={{ height: navHeight }}
    >
      {/* First, so the raised Bamboon circle paints over it. */}
      <BambooTabStripe />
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
          const openTab = () => {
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
          };
          if (tab.key === "bamboon") {
            return (
              <BamboonTab
                key={tab.key}
                active={isActive}
                label={tab.label}
                icon={tab.icon}
                onOpenTab={openTab}
                onNewPost={() => router.push("/new-post")}
              />
            );
          }
          return (
            <Pressable
              key={tab.key}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={openTab}
              className={`h-[54px] min-w-0 flex-1 items-center justify-center gap-[3px] rounded-md active:opacity-80 ${isActive ? "bg-secondary" : ""}`}
            >
              <MaterialCommunityIcons
                name={tab.icon}
                size={21}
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
    </View>
  );
}

type BamboonTabProps = {
  active: boolean;
  label: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  onOpenTab: () => void;
  onNewPost: () => void;
};

const SLOT_HEIGHT = 54;
const POP_MS = 320;
// Presses before this are ignored even without the animation.
const MIN_POP_MS = 250;
// The nav stays at default size (docs/design-system.md), so these are fixed.
const CIRCLE = 60;
const LIFT = 14;

// While Bamboon is focused its button morphs into the raised "+" that opens New post; it stays the Bamboon tab for screen readers.
function BamboonTab({
  active,
  label,
  icon,
  onOpenTab,
  onNewPost,
}: BamboonTabProps) {
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const progress = useSharedValue(active ? 1 : 0);
  // 1 = at rest, a little less while pressed: the tap feels connected to the sheet that grows out of it.
  const press = useSharedValue(1);
  // How far the raised circle pokes above the slot: the Pressable grows by this while active, so all of it takes taps
  // (and it stays inside the tab row, which Android needs to hit-test it).
  const reach = active ? CIRCLE / 2 + LIFT - SLOT_HEIGHT / 2 : 0;
  // The shine stays until the circle has faded out.
  const [shine, setShine] = useState(active);
  if (active && !shine) setShine(true);
  if (reduced && !active && shine) setShine(false);
  // When the circle finished popping in; presses before that are ignored (a quick double tap must not open New post).
  const poppedAt = useRef(0);

  useEffect(() => {
    poppedAt.current = active
      ? Date.now() + (reduced ? MIN_POP_MS : POP_MS)
      : 0;
    // The back easing overshoots on the way in, so the circle pops; leaving is a plain ease.
    progress.set(
      reduced
        ? active
          ? 1
          : 0
        : withTiming(
            active ? 1 : 0,
            {
              duration: active ? POP_MS : 200,
              easing: active
                ? Easing.out(Easing.back(1.8))
                : Easing.in(Easing.quad),
            },
            (finished) => {
              if (finished && !active) scheduleOnRN(setShine, false);
            },
          ),
    );
  }, [active, reduced, progress]);

  const smallStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.get(),
      [0, 0.45],
      [1, 0],
      Extrapolation.CLAMP,
    ),
    transform: [{ scale: interpolate(progress.get(), [0, 1], [1, 0.6]) }],
  }));
  const circleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      progress.get(),
      [0, 0.35],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      { translateY: interpolate(progress.get(), [0, 1], [0, -LIFT]) },
      { scale: interpolate(progress.get(), [0, 1], [0.35, 1]) * press.get() },
    ],
  }));

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={active ? `${label}, new post` : label}
      accessibilityHint={active ? "Opens New post" : undefined}
      accessibilityState={{ selected: active }}
      onPress={() => {
        if (!active) return onOpenTab();
        if (Date.now() >= poppedAt.current) onNewPost();
      }}
      onPressIn={() => {
        if (active && !reduced) press.set(withTiming(0.92, { duration: 80 }));
      }}
      onPressOut={() => {
        if (!reduced) press.set(withTiming(1, { duration: 120 }));
      }}
      // The squish is the press feedback while it is the circle.
      className={`min-w-0 flex-1 justify-end ${active ? "" : "active:opacity-80"}`}
      style={{ height: SLOT_HEIGHT + reach, marginBottom: reach }}
    >
      <View
        className="items-center justify-center"
        style={{ height: SLOT_HEIGHT }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              alignItems: "center",
              gap: 3,
              pointerEvents: "none",
            },
            smallStyle,
          ]}
        >
          <MaterialCommunityIcons name={icon} size={21} color={colors.muted} />
          <Text className="text-meta font-bold text-muted">{label}</Text>
        </Animated.View>
        {/* A raised, glowing circle with a gold ring and a compact shine, so it reads as the main action. */}
        <Animated.View style={[{ pointerEvents: "none" }, circleStyle]}>
          <View
            className="items-center justify-center rounded-full border-[3px] border-gold bg-primary"
            style={{
              width: CIRCLE,
              height: CIRCLE,
              boxShadow: shadowStyle(colors.primary, {
                y: 4,
                blur: 16,
                opacity: 0.55,
              }),
            }}
          >
            {shine ? <Shine compact /> : null}
            <MaterialCommunityIcons
              name="plus-thick"
              size={30}
              color={colors.onPrimary}
            />
          </View>
        </Animated.View>
      </View>
    </Pressable>
  );
}
