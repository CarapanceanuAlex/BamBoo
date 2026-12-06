import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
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
import { decorativeA11y, TierBadge } from "../components/Decor";
import { LoadingState } from "../components/LoadingState";
import { PagePhoto, PerkPage } from "../components/PerkPages";
import { SwipeBurst } from "../components/SwipeBurst";
import { PagerDots, SwipePager } from "../components/SwipePager";
import { celebrationPhotos, couplePhoto } from "../data/celebration";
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

// Shown after a paid test payment (the paywall replaces itself with this): full-screen pages to swipe through. A tier the user does not have goes to Discover.
export default function PaymentSuccessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, ui } = useAppTheme();
  const [page, setPage] = useState(0);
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

  const lastPage = unlocked.length + 1;
  const onLast = page === lastPage;
  const startSwiping = () =>
    // Pop back to Discover; after a web reload (Mollie redirect) there is nothing to pop, so replace
    // instead, and the browser's Back never returns here.
    router.canDismiss()
      ? router.dismissTo("/discover")
      : router.replace("/discover");

  const welcome = (
    <View key="welcome" className="flex-1 items-center gap-3 pt-3">
      <PagePhoto photo={celebrationPhotos[0]} />
      <View
        className="h-[110px] w-full items-center justify-center"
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
      <Text className="text-center text-body text-ink">
        Swipe to see what you just unlocked.
      </Text>
    </View>
  );

  const perkPages = unlocked.map((id, i) => (
    <PerkPage
      key={id}
      id={id}
      tier={paidTier}
      photo={celebrationPhotos[(i + 1) % celebrationPhotos.length]}
      active={page === i + 1}
    />
  ));

  const finale = (
    <View key="ready" className="flex-1 items-center gap-4 pt-3">
      {/* Always two pandas together on the last page. */}
      <PagePhoto photo={couplePhoto} />
      <Text
        accessibilityRole="header"
        className="text-center text-title font-extrabold text-ink"
      >
        Ready to find your bookie?
      </Text>
      <View className="w-full gap-3">
        <Button icon="cards" label="Start swiping" onPress={startSwiping} />
      </View>
      {subscription?.renewsAt ? (
        <Text className="text-center text-label text-muted">
          Next renewal: {formatDate(subscription.renewsAt)}
        </Text>
      ) : null}
    </View>
  );

  // Full screen, one page at a time: welcome, each unlocked perk, then the way into the app.
  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <SwipePager
        index={page}
        onIndexChange={setPage}
        style={{ flex: 1 }}
        pages={[welcome, ...perkPages, finale]}
      />
      <View className="min-h-11 flex-row items-center justify-between">
        <PagerDots count={lastPage + 1} index={page} />
        {onLast ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Next"
            onPress={() => setPage(page + 1)}
            className="min-h-11 flex-row items-center gap-1 px-2 active:opacity-80"
          >
            <Text className="text-body font-bold text-primary">Next</Text>
            <MaterialCommunityIcons
              {...decorativeA11y}
              name="chevron-right"
              size={ui(20)}
              color={colors.primary}
            />
          </Pressable>
        )}
      </View>
    </View>
  );
}
