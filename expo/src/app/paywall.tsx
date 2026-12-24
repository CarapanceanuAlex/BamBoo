import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";

import { AppModal } from "../components/AppModal";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { CurrencyIcon, decorativeA11y, TierBadge } from "../components/Decor";
import { FieldError } from "../components/FieldError";
import { SettingsScreen } from "../components/SettingsScreen";
import { useSubscription } from "../state/subscription";
import { usePayments } from "../state/payments";
import { asPerk, formatPrice, perkIds, perks, tierIds, tiers } from "../tiers";
import { shadowStyle, useAppTheme } from "../theme";
import type { TierId } from "../types";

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
  const { tier, status, reload } = useSubscription();
  const { plan, start, check, clearError } = usePayments();
  const [picked, setPicked] = useState<TierId | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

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

  // A plan paid while this page is open (or the checkout it came back from) moves on to the success page.
  const returning = params.payment === "pending";
  const seenCredits = useRef(returning ? 0 : plan.credits);
  useEffect(() => {
    // The store reloads the plan before it counts the credit.
    if (plan.credits === seenCredits.current || tier === "free") return;
    seenCredits.current = plan.credits;
    // Replace, so Back from the success screen skips the paywall.
    router.replace({
      pathname: "/payment-success",
      params: { tier },
    });
  }, [plan.credits, tier, router]);

  const openConfirm = () => {
    clearError("plan");
    setConfirmOpen(true);
  };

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
        {plan.notice ? (
          <Card className="gap-2 rounded-[7px] p-4">
            <Text className="text-label font-bold text-ink">{plan.notice}</Text>
            {plan.awaiting ? (
              <Button
                label="Check again"
                loading={plan.busy}
                onPress={() => void check("plan")}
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
            selected === "free" ? router.push("/downgrade") : openConfirm()
          }
        />
      </>
      <AppModal
        visible={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={`Get ${tiers[selected].name}?`}
        primaryAction={{
          label: "Pay with Mollie (test)",
          onPress: () =>
            void start({ tier: selected }, () => setConfirmOpen(false)),
          loading: plan.busy,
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
          {plan.error ? <FieldError>{plan.error}</FieldError> : null}
        </View>
      </AppModal>
    </SettingsScreen>
  );
}
