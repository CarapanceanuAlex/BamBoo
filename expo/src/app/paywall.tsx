import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";

import { userMessage } from "../api";
import { pendingPayment, startCheckout, waitForPayment } from "../api/payments";
import { AppModal } from "../components/AppModal";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { CurrencyIcon, decorativeA11y, TierBadge } from "../components/Decor";
import { FieldError } from "../components/FieldError";
import { SettingsScreen } from "../components/SettingsScreen";
import { useSubscription } from "../state/subscription";
import { asPerk, formatPrice, perkIds, perks, tierIds, tiers } from "../tiers";
import { shadowStyle, useAppTheme } from "../theme";
import type { TierId } from "../types";

const failureNotice: Record<"failed" | "canceled" | "expired", string> = {
  failed: "The payment failed. Please try again.",
  canceled: "Payment canceled. You were not charged.",
  expired: "The payment expired. Please try again.",
};

const planShadow = { y: 5, blur: 9, opacity: 0.1 };
// Plan cards take most of the width so the next one peeks in from the side.
const cardShare = 0.72;
const cardGap = 12;

// Mollie test-mode checkout (hosted page, no real money). ?perk=<perk> highlights that perk and preselects the cheapest plan that has it;
// ?plan=<tier> preselects that plan; ?welcome=1 (right after the first profile setup) turns Back into "Maybe later" and continues to the tabs.
export default function PaywallScreen() {
  const router = useRouter();
  const { colors, ui } = useAppTheme();
  const params = useLocalSearchParams<{
    perk?: string;
    plan?: string;
    welcome?: string;
    payment?: string;
  }>();
  const perkParam = Array.isArray(params.perk) ? params.perk[0] : params.perk;
  const perk = asPerk(perkParam);
  const planParam = tierIds.find((id) => id === params.plan);
  const welcome = params.welcome === "1";
  const { tier, status, reload, changeTier } = useSubscription();
  const [picked, setPicked] = useState<TierId | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // A payment Mollie has not finished yet; "Check again" polls it.
  const [pendingId, setPendingId] = useState<string | null>(null);
  // A paid payment whose plan change failed; Try again re-runs only that.
  const [upgradeFor, setUpgradeFor] = useState<{
    paymentId: string;
    tier: TierId;
  } | null>(null);
  const [notice, setNotice] = useState("");

  // Without a perk, suggest the next plan up.
  const suggested: TierId = perk
    ? perks[perk].unlockedBy
    : tier === "free"
      ? "plus"
      : "premium";
  // ?plan= (from the Shop) wins over the suggestion.
  const selected = picked ?? planParam ?? suggested;
  const carousel = useRef<ScrollView>(null);
  const [carouselWidth, setCarouselWidth] = useState(0);
  const cardWidth = Math.round(carouselWidth * cardShare);
  const cardInterval = cardWidth ? cardWidth + cardGap : 0;
  // Start on the suggested plan once the width is known.
  const scrolledToStart = useRef(false);
  useEffect(() => {
    if (!cardInterval || scrolledToStart.current) return;
    scrolledToStart.current = true;
    const index = tierIds.indexOf(selected);
    if (index > 0)
      carousel.current?.scrollTo({ x: index * cardInterval, animated: false });
  }, [cardInterval, selected]);
  const isCurrent = selected === tier;

  // Stops state updates after leaving the screen (polling takes a few seconds).
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // A ref, because two taps can land before the busy state renders.
  const starting = useRef(false);

  const clearStored = () => {
    if (Platform.OS === "web") pendingPayment.clear("plan");
  };

  // Security note: the client upgrades the plan itself after "paid", which a user could fake; the real backend must do it.
  const upgrade = async (paymentId: string, paidTier: TierId) => {
    try {
      await changeTier(paidTier);
    } catch {
      // The money is taken: keep the payment id so Try again re-runs only the upgrade.
      if (!mounted.current) return;
      setPendingId(null);
      setUpgradeFor({ paymentId, tier: paidTier });
      setNotice("Payment received — upgrading failed. Try again.");
      return;
    }
    clearStored();
    if (!mounted.current) return;
    setPendingId(null);
    setUpgradeFor(null);
    setNotice("");
    // Replace, so Back from the success screen skips the paywall.
    router.replace({
      pathname: "/payment-success",
      params: { tier: paidTier },
    });
  };

  // Looks the payment up on the server and acts on its status.
  const settle = async (paymentId: string) => {
    const result = await waitForPayment(paymentId);
    if (!mounted.current) return;
    if (result.status === "open") {
      setPendingId(paymentId);
      setNotice("Payment pending — we'll check again.");
      return;
    }
    if (result.status === "paid" && result.tier) {
      await upgrade(paymentId, result.tier);
      return;
    }
    clearStored();
    setPendingId(null);
    setNotice(
      result.status === "paid"
        ? "Payment received but the plan is unknown. Contact support."
        : failureNotice[result.status],
    );
  };

  // A failed lookup leaves the payment unknown, so keep it pending and offer Check again.
  const settleSafe = (paymentId: string) =>
    settle(paymentId).catch((e) => {
      if (!mounted.current) return;
      setPendingId(paymentId);
      setNotice(userMessage(e, "Could not check the payment. Try again."));
    });

  const confirm = async () => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    setError("");
    try {
      let checkout;
      try {
        checkout = await startCheckout({ tier: selected });
      } catch (e) {
        if (mounted.current) {
          setError(userMessage(e, "Could not start the payment. Try again."));
        }
        return;
      }
      setConfirmOpen(false);
      if (Platform.OS === "web") {
        // The page leaves for Mollie; the id waits in sessionStorage for the way back (a new Subscribe replaces an old id).
        pendingPayment.save("plan", checkout.paymentId);
        window.location.assign(checkout.checkoutUrl);
        return;
      }
      await WebBrowser.openAuthSessionAsync(
        checkout.checkoutUrl,
        checkout.returnUrl,
      ).catch(() => undefined);
      // Success or dismiss, Mollie decides what happened.
      await settleSafe(checkout.paymentId);
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const retry = async () => {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      if (upgradeFor) await upgrade(upgradeFor.paymentId, upgradeFor.tier);
      else if (pendingId) await settleSafe(pendingId);
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  // Back from Mollie on web (?payment=pending): the page reloaded, so check the stored payment once the plan has loaded.
  // A plain visit drops any abandoned id instead.
  const returning = params.payment === "pending";
  const resumed = useRef(false);
  useEffect(() => {
    if (Platform.OS !== "web" || status !== "ready" || resumed.current) return;
    resumed.current = true;
    if (!returning) {
      pendingPayment.clear("plan");
      return;
    }
    const id = pendingPayment.read("plan");
    if (!id) return;
    // Hold new purchases while it settles, or a second checkout would overwrite the stored id.
    starting.current = true;
    // Deferred a tick so no state is set during the effect itself.
    void Promise.resolve().then(async () => {
      setBusy(true);
      try {
        await settleSafe(id);
      } finally {
        starting.current = false;
        if (mounted.current) setBusy(false);
      }
    });
    // settleSafe only reads refs, state setters and changeTier; running once per ready plan is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  const leaveWelcome = () =>
    router.canGoBack() ? router.back() : router.replace("/discover");

  return (
    <SettingsScreen
      title="Go further"
      status={status}
      onRetry={reload}
      // Hardware and swipe back already return to Discover (the paywall is pushed on top of it); a deep link has no history.
      onBack={welcome ? leaveWelcome : undefined}
      headerAction={
        welcome ? { label: "Maybe later", onPress: leaveWelcome } : undefined
      }
    >
      <Text className="text-caption font-bold text-muted">
        Test mode: payments go through Mollie test checkout, no real money.
      </Text>
      <>
        {notice ? (
          <Card className="gap-2 rounded-[7px] p-4">
            <Text className="text-label font-bold text-ink">{notice}</Text>
            {pendingId || upgradeFor ? (
              <Button
                label={upgradeFor ? "Try again" : "Check again"}
                loading={busy}
                onPress={() => void retry()}
              />
            ) : null}
          </Card>
        ) : null}
        {/* Tinder-style: plan cards scroll sideways (the next one peeks in); the chosen plan's perks list below. */}
        <ScrollView
          ref={carousel}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={cardInterval || undefined}
          decelerationRate="fast"
          scrollEventThrottle={16}
          // Web: keep the touch from reaching the page's ScrollView, which would ask to take over and log
          // "ScrollView doesn't take rejection well" (react-native-web responder quirk; scrolling is unaffected).
          onTouchStart={(e) => {
            if (Platform.OS === "web") e.stopPropagation();
          }}
          onLayout={(e) => setCarouselWidth(e.nativeEvent.layout.width)}
          onScroll={(e) => {
            if (!cardInterval) return;
            const index = Math.round(
              e.nativeEvent.contentOffset.x / cardInterval,
            );
            const id = tierIds[index];
            if (id && id !== selected) setPicked(id);
          }}
          // Bleeds to the screen edges, so the next card peeks out from the side.
          className="-mx-[18px]"
          contentContainerStyle={{ paddingHorizontal: 18, gap: cardGap }}
        >
          {tierIds.map((id, index) => {
            const info = tiers[id];
            const current = id === tier;
            const isSelected = id === selected;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={`${info.name}, ${formatPrice(id)}${current ? ", current plan" : ""}`}
                accessibilityState={{ checked: isSelected }}
                onPress={() => {
                  setPicked(id);
                  carousel.current?.scrollTo({
                    x: index * cardInterval,
                    animated: true,
                  });
                }}
                style={{ width: cardWidth || undefined }}
                className={`rounded-[11px] border-2 p-[2px] ${isSelected ? "border-gold" : "border-transparent"}`}
              >
                <View
                  className="rounded-[7px]"
                  style={{
                    boxShadow: shadowStyle(colors.shadow, planShadow),
                  }}
                >
                  <Card className="min-h-[150px] justify-between gap-3 rounded-[7px] p-4">
                    <View className="flex-row items-start gap-2">
                      <View className="flex-1 flex-row items-center gap-2">
                        <Text
                          numberOfLines={1}
                          className="shrink text-section font-extrabold text-ink"
                        >
                          {info.name}
                        </Text>
                        <TierBadge tier={id} size="sm" />
                      </View>
                      {isSelected ? (
                        <MaterialCommunityIcons
                          {...decorativeA11y}
                          name="check"
                          size={24}
                          color={colors.gold}
                        />
                      ) : null}
                    </View>
                    {current ? (
                      <View className="self-start rounded-full bg-primary px-2 py-[2px]">
                        <Text className="text-meta font-extrabold text-on-primary">
                          Current
                        </Text>
                      </View>
                    ) : null}
                    <Text className="text-button font-bold text-ink">
                      {formatPrice(id)}
                    </Text>
                  </Card>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
        <Card className="gap-2 rounded-[7px] p-4">
          <Text className="self-center text-meta font-bold text-muted">
            Included with {tiers[selected].name}
          </Text>
          {perkIds.map((perkId) => {
            const value = perks[perkId].values[selected];
            if (!value) return null;
            const highlighted = perkId === perk;
            return (
              <View
                key={perkId}
                className={`flex-row items-center gap-3 rounded-md px-1 py-1 ${highlighted ? "bg-secondary" : ""}`}
              >
                <MaterialCommunityIcons
                  {...decorativeA11y}
                  name="check"
                  size={20}
                  color={colors.primary}
                />
                <View className="flex-1">
                  <Text
                    className={`text-body text-ink ${highlighted ? "font-extrabold" : "font-bold"}`}
                  >
                    {perks[perkId].label}
                  </Text>
                  <Text
                    className={`text-caption ${highlighted ? "text-ink" : "text-muted"}`}
                  >
                    {value}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
        {perk === "superLikes" || perk === "undos" ? (
          <Button
            variant="secondary"
            leading={<CurrencyIcon kind="bamboo" size={ui(24)} />}
            label="Or get extras with bamboo in the Shop"
            onPress={() => router.replace("/shop")}
          />
        ) : null}
        <Button
          shiny={selected !== "free"}
          variant="gold"
          label={isCurrent ? "Your current plan" : "Continue"}
          disabled={isCurrent}
          // Free needs no payment: the downgrade page shows what is lost, then switches.
          onPress={() =>
            selected === "free"
              ? router.push("/downgrade")
              : setConfirmOpen(true)
          }
        />
      </>
      <AppModal
        visible={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Get ${tiers[selected].name}?`}
        primaryAction={{
          label: "Pay with Mollie (test)",
          onPress: () => void confirm(),
          loading: busy,
        }}
        secondaryAction={{
          label: "Cancel",
          onPress: () => setConfirmOpen(false),
        }}
      >
        <View className="gap-3">
          <View className="rounded-md border-2 border-gold p-3">
            <Text className="text-body font-extrabold text-ink">
              Test mode: Mollie test payment, no real money
            </Text>
          </View>
          <Text className="text-body text-ink">
            {tiers[selected].name} costs {formatPrice(selected)}. You pay the
            first month on the Mollie test page; no real card is needed.
          </Text>
          {error ? <FieldError>{error}</FieldError> : null}
        </View>
      </AppModal>
    </SettingsScreen>
  );
}
