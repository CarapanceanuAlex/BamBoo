import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useBambooFly } from "../state/bambooFly";
import { useWallet } from "../state/wallet";
import { useCountUp } from "../useCountUp";
import { useAppTheme } from "../theme";
import { CurrencyIcon } from "./Decor";

// Top-left counter on every tab (no pill around it): the bamboo and coin balances, a link to the Shop. Only the bamboo part is the flight target. While a claim animation
// runs it shows the fly state's number, which lags the wallet until the last bundle lands.
export function BambooCounter({ link = true }: { link?: boolean }) {
  const { ui } = useAppTheme();
  const router = useRouter();
  const wallet = useWallet();
  const fly = useBambooFly();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const viewRef = useRef<View>(null);
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  // The "−amount" that floats down and fades after a purchase.
  const [spent, setSpent] = useState<{ id: number; amount: number } | null>(
    null,
  );
  const spentT = useSharedValue(1);

  const ready = wallet.status === "ready" && wallet.wallet !== null;
  const shown = fly.override ?? wallet.wallet?.bamboo ?? 0;
  const coins = useCountUp(wallet.wallet?.coins ?? 0, ready);

  // Only the focused tab's counter is the flight target.
  const { register } = fly;
  useEffect(() => {
    if (!focused || !ready) return;
    return register({
      get view() {
        return viewRef.current;
      },
      bump: () =>
        scale.set(
          withSequence(
            withTiming(1.15, { duration: 70 }),
            withSpring(1, { damping: 8, stiffness: 300 }),
          ),
        ),
      dip: (amount) => {
        scale.set(
          withSequence(
            withTiming(0.85, { duration: 90 }),
            withSpring(1, { damping: 9, stiffness: 260 }),
          ),
        );
        setSpent((prev) => ({ id: (prev?.id ?? 0) + 1, amount }));
        spentT.set(0);
        spentT.set(withTiming(1, { duration: 900 }));
      },
    });
  }, [focused, ready, register, scale, spentT]);

  // Reduced motion: no particles, a short fade when the number changes.
  useEffect(() => {
    if (!reduced) return;
    opacity.set(0.3);
    opacity.set(withTiming(1, { duration: 200 }));
  }, [shown, reduced, opacity]);

  const style = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));
  const spentStyle = useAnimatedStyle(() => ({
    opacity: 1 - spentT.get(),
    transform: [{ translateY: 6 + spentT.get() * 22 }],
  }));

  if (!ready) return null;

  const bamboo = (
    <Animated.View ref={viewRef} collapsable={false} style={style}>
      {spent && !reduced ? (
        // Position in style (NativeWind does not style Reanimated views); the plain Text keeps the scaled classes.
        <Animated.View
          key={spent.id}
          {...{ accessible: false, importantForAccessibility: "no" as const }}
          style={[
            {
              position: "absolute",
              left: 0,
              top: "100%",
              pointerEvents: "none",
            },
            spentStyle,
          ]}
        >
          <Text className="text-label font-extrabold text-danger">
            −{spent.amount}
          </Text>
        </Animated.View>
      ) : null}
      <View className="min-h-11 flex-row items-center gap-1">
        <CurrencyIcon kind="bamboo" size={ui(40)} />
        <Text
          className="text-heading font-extrabold text-ink"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {shown}
        </Text>
      </View>
    </Animated.View>
  );
  const content = (
    <>
      {bamboo}
      <View className="min-h-11 flex-row items-center gap-1">
        <CurrencyIcon kind="coin" size={ui(32)} />
        <Text
          className="text-section font-extrabold text-ink"
          style={{ fontVariant: ["tabular-nums"] }}
        >
          {coins}
        </Text>
      </View>
    </>
  );
  const balances = `${wallet.wallet?.bamboo} bamboo, ${wallet.wallet?.coins} coins`;
  const box = "min-h-11 min-w-11 flex-row items-center justify-center gap-2";

  return link ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${balances}. Open the Shop`}
      onPress={() => router.navigate("/shop")}
      className={`${box} active:opacity-80`}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={balances} className={box}>
      {content}
    </View>
  );
}
