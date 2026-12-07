import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Redirect, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { userMessage } from "../api";
import { Button } from "../components/Button";
import { decorativeA11y } from "../components/Decor";
import { FieldError } from "../components/FieldError";
import { LoadingState } from "../components/LoadingState";
import { PagePhoto, PerkPage } from "../components/PerkPages";
import { PagerDots, SwipePager } from "../components/SwipePager";
import { celebrationPhotos, sadPhoto } from "../data/celebration";
import { useSubscription } from "../state/subscription";
import { useAppTheme } from "../theme";
import { perkIds, perks, tiers } from "../tiers";

// "Switch to Free" from the Shop, the paywall or Manage subscription lands here first: full-screen pages of what
// the current plan gives that Free doesn't, ending on one sad panda and the choice. Free users have nothing to lose.
export default function DowngradeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, ui } = useAppTheme();
  const { tier, status, changeTier } = useSubscription();
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Set once the switch succeeded: the plan is Free now, but the page goes back instead of redirecting.
  const left = useRef(false);
  // A ref too: a second tap before busy renders would change the plan and go back twice.
  const leaving = useRef(false);

  const back = () =>
    router.canGoBack() ? router.back() : router.replace("/shop");

  if (status === "loading") return <LoadingState className="p-7" />;
  // eslint-disable-next-line react-hooks/refs -- read once per render to skip the redirect while leaving
  if (left.current) return null;
  if (status === "error" || tier === "free") return <Redirect href="/shop" />;

  const plan = tiers[tier].name;
  const lost = perkIds.filter(
    (id) =>
      perks[id].values[tier] &&
      perks[id].values[tier] !== perks[id].values.free,
  );
  const lastPage = lost.length + 1;

  const leave = async () => {
    if (leaving.current) return;
    leaving.current = true;
    setBusy(true);
    setError("");
    try {
      await changeTier("free");
      left.current = true;
      back();
    } catch (e) {
      setError(userMessage(e, "Could not change your plan. Try again."));
      leaving.current = false;
      setBusy(false);
    }
  };

  const intro = (
    <View key="intro" className="flex-1 items-center gap-3 pt-3">
      <PagePhoto photo={celebrationPhotos[0]} />
      <Text
        accessibilityRole="header"
        className="text-center text-title font-extrabold text-ink"
      >
        Are you sure you want to leave us?
      </Text>
      <Text className="text-center text-button text-ink">
        Here&apos;s what you will lose with {plan}:
      </Text>
      <Text className="text-center text-label text-muted">
        Swipe to see each one.
      </Text>
    </View>
  );

  const lostPages = lost.map((id, i) => (
    <PerkPage
      key={id}
      id={id}
      tier={tier}
      photo={celebrationPhotos[(i + 1) % celebrationPhotos.length]}
      losing
      active={page === i + 1}
    />
  ));

  const finale = (
    <View key="goodbye" className="flex-1 items-center gap-4 pt-3">
      {/* Always one sad panda on the last page. */}
      <PagePhoto photo={sadPhoto} />
      <Text
        accessibilityRole="header"
        className="text-center text-title font-extrabold text-ink"
      >
        We&apos;ll miss you
      </Text>
      <Text className="text-center text-body text-ink">
        Free starts right away. Test mode: nothing was charged, so nothing is
        refunded.
      </Text>
      <View className="w-full gap-3">
        <Button icon="heart" label={`Keep ${plan}`} onPress={back} />
      </View>
      {/* A quiet link, so keeping the plan stays the obvious choice. */}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, busy }}
        disabled={busy}
        onPress={() => void leave()}
        className="min-h-11 justify-center px-3 active:opacity-80"
      >
        <Text className="text-label font-bold text-danger underline">
          {busy ? "Switching…" : "Switch to Free"}
        </Text>
      </Pressable>
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );

  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <View className="mt-3 h-11 flex-row items-center">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Keep ${plan}`}
          hitSlop={8}
          onPress={back}
          className="-ml-2 h-11 w-11 items-center justify-center active:opacity-80"
        >
          <MaterialCommunityIcons
            {...decorativeA11y}
            name="close"
            size={ui(26)}
            color={colors.primary}
          />
        </Pressable>
      </View>
      <SwipePager
        index={page}
        onIndexChange={setPage}
        style={{ flex: 1 }}
        pages={[intro, ...lostPages, finale]}
      />
      <View className="min-h-11 flex-row items-center justify-between">
        <PagerDots count={lastPage + 1} index={page} />
        {page === lastPage ? null : (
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
