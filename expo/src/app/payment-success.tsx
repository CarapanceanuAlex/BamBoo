import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { BambooFrame, decorativeA11y, TierBadge } from "../components/Decor";
import { useScrollUnderTop } from "../components/PushedScene";
import { LoadingState } from "../components/LoadingState";
import { SwipeBurst } from "../components/SwipeBurst";
import { useSubscription } from "../state/subscription";
import { useAppTheme } from "../theme";
import { perkIds, perks, tiers } from "../tiers";
import type { TierId } from "../types";

const noop = () => undefined;

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

// Shown after a paid test payment (the paywall replaces itself with this). A tier the user does not have goes to Discover.
export default function PaymentSuccessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollTop = useScrollUnderTop();
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const params = useLocalSearchParams<{ tier?: string }>();
  const tierParam = Array.isArray(params.tier) ? params.tier[0] : params.tier;
  const { tier, status, subscription } = useSubscription();

  // The seal stamps in from large; with reduced motion it only fades.
  const stamp = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    stamp.set(
      reduced
        ? withTiming(1, { duration: 250 })
        : withDelay(150, withSpring(1, { damping: 9, stiffness: 140 })),
    );
  }, [stamp, reduced]);
  const stampStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, stamp.get() * 2),
    transform: reduced ? [] : [{ scale: 2.2 - 1.2 * stamp.get() }],
  }));

  if (status === "loading") return <LoadingState className="p-7" />;
  // Deep link or reload with a plan the user does not have.
  if (status === "error" || tier === "free" || tierParam !== tier) {
    return <Redirect href="/discover" />;
  }

  const paidTier: TierId = tier;
  const unlocked = perkIds.filter((id) => perks[id].values[paidTier]);

  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <ScrollView
        {...scrollTop.scrollProps}
        className="flex-1"
        contentContainerClassName="gap-5 py-4"
        contentContainerStyle={{ paddingTop: scrollTop.pad(16) }}
        showsVerticalScrollIndicator={false}
      >
        <BambooFrame className="mx-[26px] my-8">
          <View className="items-center gap-3 px-4 py-6">
            <View
              className="h-[130px] w-full items-center justify-center"
              style={{ overflow: "visible" }}
            >
              <Animated.View style={stampStyle}>
                <TierBadge tier={paidTier} size="lg" />
              </Animated.View>
              {/* Happy pandas for Bamboo+, in-love pandas for Premium; none with reduced motion. */}
              {reduced ? null : (
                // The Like burst starts at 75% across; shifting its layer left by 25% centres it on the badge.
                <View
                  style={{
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: paidTier === "premium" ? 0 : "-25%",
                    right: paidTier === "premium" ? 0 : "25%",
                  }}
                >
                  <SwipeBurst
                    id={1}
                    direction={paidTier === "premium" ? "superlike" : "like"}
                    onDone={noop}
                  />
                </View>
              )}
            </View>
            <Text
              accessibilityRole="header"
              className="text-center text-title font-extrabold text-ink"
            >
              Welcome to {tiers[paidTier].name}
            </Text>
            <Text className="text-center text-label font-bold text-muted">
              Payment received (test mode — no real money)
            </Text>
          </View>
        </BambooFrame>
        <View className="gap-2">
          <Text className="text-button font-extrabold text-ink">
            Now unlocked
          </Text>
          {unlocked.map((id) => (
            <View key={id} className="flex-row items-center gap-2">
              <MaterialCommunityIcons
                {...decorativeA11y}
                name={perks[id].icon}
                size={18}
                color={colors.primary}
              />
              <Text className="flex-1 text-label text-ink">
                {perks[id].label}
              </Text>
              <Text className="text-caption text-muted">
                {perks[id].values[paidTier]}
              </Text>
            </View>
          ))}
        </View>
        {subscription?.renewsAt ? (
          <Text className="text-label text-ink">
            Next renewal: {formatDate(subscription.renewsAt)}
          </Text>
        ) : null}
      </ScrollView>
      <View className="gap-3">
        <Button
          icon="cards"
          label="Start swiping"
          // Pop back to Discover; after a web reload (Mollie redirect) there is nothing to pop, so replace
          // instead, and the browser's Back never returns here.
          onPress={() =>
            router.canDismiss()
              ? router.dismissTo("/discover")
              : router.replace("/discover")
          }
        />
        <Button
          variant="secondary"
          label="Manage subscription"
          // Drop the paywall from the stack first, so Back from settings lands on the app.
          onPress={() => {
            if (!router.canDismiss()) {
              router.replace("/settings/subscription");
              return;
            }
            router.dismissTo("/discover");
            router.push("/settings/subscription");
          }}
        />
      </View>
    </View>
  );
}
