import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

import { userMessage } from "../../api";
import { AppModal } from "../../components/AppModal";
import { useBottomNavHeight } from "../../components/BottomNav";
import { useScrollUnderTop } from "../../components/PushedScene";
import { BambooCounter } from "../../components/BambooCounter";
import { BestSellerSticker } from "../../components/BestSellerSticker";
import { Button } from "../../components/Button";
import { WaveText } from "../../components/WaveText";
import { Card } from "../../components/Card";
import { useCurrencyBurst } from "../../components/CurrencyBurst";
import {
  BambooCanopy,
  CurrencyIcon,
  decorativeA11y,
  SumiBackdrop,
  TierBadge,
} from "../../components/Decor";
import { ErrorState } from "../../components/ErrorState";
import { FieldError } from "../../components/FieldError";
import { LoadingState } from "../../components/LoadingState";
import { useBambooFly } from "../../state/bambooFly";
import { usePackPurchase } from "../../state/packPurchase";
import { useSubscription } from "../../state/subscription";
import { useWallet } from "../../state/wallet";
import {
  coinPacks,
  DAILY_BAMBOO,
  exchangeItems,
  formatPackPrice,
  isFluteActive,
  monthlyBonus,
  shopItems,
} from "../../shop";
import { shadowStyle, useAppTheme } from "../../theme";
import {
  boostPhase,
  formatCountdown,
  formatPrice,
  tierIds,
  tiers,
} from "../../tiers";
import { useCountUp } from "../../useCountUp";
import type { CoinPack, ExchangeItem, ShopItem, TierId } from "../../types";

const itemLabel = (item: ShopItem) =>
  `${item.quantity} extra ${item.kind === "superLikes" ? "super-like" : "undo"}${item.quantity > 1 ? "s" : ""}`;

const exchangeLabel = (item: ExchangeItem) =>
  item.kind === "bamboo"
    ? `${item.quantity} bamboo`
    : item.kind === "lantern"
      ? "Lantern"
      : "Flute";
const exchangeNote: Record<ExchangeItem["kind"], string> = {
  bamboo: "Spend it on extra super-likes and undos.",
  lantern: "A 30-minute boost: your profile is shown first. Any plan.",
  flute: "See who liked you for 24 hours. Any plan.",
};

const sectionShadow = { y: 5, blur: 9, opacity: 0.1 };
// A soft gold glow for the best-value pack.
const glowShadow = { y: 0, blur: 14, opacity: 0.45 };
// Small buttons keep the 44px target.
const compact =
  "min-h-[44px] min-w-[96px] flex-row items-center justify-center gap-2 px-4 py-2";
// Warm paper card with a gold hairline; the Shop's card look.
const paperCard = "rounded-[7px] border border-accent bg-paper p-4";

// Lantern dot, title and a thin gold line that runs to the edge.
function SectionTitle({ children }: { children: string }) {
  return (
    <View className="mb-3 mt-7 flex-row items-center gap-3">
      <View
        {...decorativeA11y}
        className="h-[10px] w-[10px] rounded-full bg-lacquer"
      />
      <Text
        accessibilityRole="header"
        className="text-section font-extrabold text-ink"
      >
        {children}
      </Text>
      <View {...decorativeA11y} className="h-px flex-1 bg-accent" />
    </View>
  );
}

// Small red seal stamp with a bamboo glyph.
function MarketSeal() {
  return (
    <View
      {...decorativeA11y}
      className="h-8 w-8 items-center justify-center rounded-[3px] bg-lacquer"
    >
      <Text className="text-label font-extrabold text-lantern-glyph">竹</Text>
    </View>
  );
}

// Slow drifting mist: two soft translucent bands. Static under reduced motion.
function Mist() {
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      t.set(0.5);
      return;
    }
    t.set(
      withRepeat(
        withTiming(1, { duration: 14000, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(t);
  }, [reduced, t]);
  const upper = useAnimatedStyle(() => ({
    transform: [{ translateX: -40 + t.get() * 80 }],
  }));
  const lower = useAnimatedStyle(() => ({
    transform: [{ translateX: 40 - t.get() * 80 }],
  }));
  const band = {
    position: "absolute",
    height: 54,
    width: "80%",
    borderRadius: 999,
    backgroundColor: colors.card,
    opacity: 0.55,
  } as const;
  return (
    <View
      {...decorativeA11y}
      className="pointer-events-none absolute inset-0"
      style={{ pointerEvents: "none" }}
    >
      <Animated.View style={[band, { top: 44, left: "-10%" }, upper]} />
      <Animated.View style={[band, { bottom: 18, right: "-10%" }, lower]} />
    </View>
  );
}

// Time left until the next claim, e.g. "5 h 20 min".
function untilReset(iso: string | null | undefined) {
  if (!iso) return "";
  const mins = Math.max(
    0,
    Math.ceil((new Date(iso).getTime() - Date.now()) / 60000),
  );
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h} h ${mins % 60} min` : `${mins} min`;
}

// Owned lanterns and flutes, with the time left while one is active.
function Treasures() {
  const { colors, ui } = useAppTheme();
  const wallet = useWallet();
  const { subscription, lightLantern } = useSubscription();
  const [now, setNow] = useState(() => new Date());
  const [busyId, setBusyId] = useState<string | null>(null);
  const busy = useRef(false);
  const [error, setError] = useState("");
  const until = wallet.wallet?.likesUnlockedUntil ?? null;
  const boost = subscription ? boostPhase(subscription.boost, now) : null;
  const lit = boost?.phase === "active";
  const playing = isFluteActive(until, now);

  useEffect(() => {
    if (!lit && !playing) return;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [lit, playing]);

  const use = async (id: string, action: () => Promise<void>) => {
    // A ref, not state: a fast double tap must not light two lanterns before the re-render.
    if (busy.current) return;
    busy.current = true;
    setBusyId(id);
    setError("");
    try {
      await action();
      setNow(new Date());
    } catch (e) {
      setError(userMessage(e, "Something went wrong. Try again."));
    } finally {
      busy.current = false;
      setBusyId(null);
    }
  };

  const treasures = [
    {
      id: "lantern" as const,
      count: wallet.lanterns,
      name: "Lanterns",
      status: lit
        ? `Lit: you are shown first for ${formatCountdown(boost?.msLeft ?? 0)} more.`
        : "Shows your profile first for 30 minutes.",
      label: lit ? "Light another" : "Light a lantern",
      icon: "fire" as const,
      disabled: false,
      action: lightLantern,
    },
    {
      id: "flute" as const,
      count: wallet.flutes,
      name: "Flutes",
      status: playing
        ? `Playing: you can see who liked you for ${formatCountdown(new Date(until ?? 0).getTime() - now.getTime())} more.`
        : "Shows who liked you for 24 hours.",
      label: playing ? "Playing" : "Play the flute",
      icon: "music" as const,
      disabled: playing,
      action: wallet.playFlute,
    },
  ];

  return (
    <View className="gap-3">
      {treasures.map((t) => (
        <View
          key={t.id}
          className={`gap-2 ${paperCard}`}
          style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
        >
          <View className="flex-row items-center gap-3">
            <CurrencyIcon kind={t.id} size={ui(56)} />
            <View className="min-w-0 flex-1">
              <Text className="text-body font-extrabold text-ink">
                {t.name}: {t.count}
              </Text>
              <Text className="text-caption text-muted">{t.status}</Text>
            </View>
          </View>
          <Button
            shiny
            variant="gold"
            icon={t.icon}
            label={t.label}
            disabled={t.count < 1 || t.disabled}
            loading={busyId === t.id}
            onPress={() => void use(t.id, t.action)}
            className={compact}
          />
          {t.count < 1 && !t.disabled ? (
            <Text className="text-caption text-muted">
              You have none. Get one in the Exchange.
            </Text>
          ) : null}
        </View>
      ))}
      {error ? <FieldError>{error}</FieldError> : null}
    </View>
  );
}

export default function ShopScreen() {
  const { colors, ui } = useAppTheme();
  const router = useRouter();
  const navHeight = useBottomNavHeight();
  const scrollTop = useScrollUnderTop();
  const params = useLocalSearchParams<{ payment?: string }>();
  const wallet = useWallet();
  const fly = useBambooFly();
  const claimRef = useRef<View>(null);
  // The exchange button being pressed, so bundles fly from it.
  const exchangeRefs = useRef<Record<string, View | null>>({});
  // Every purchase sends the bought currency rising up the screen.
  const burst = useCurrencyBurst();
  const { tier } = useSubscription();
  const purchase = usePackPurchase(params.payment === "pending");
  const [pack, setPack] = useState<CoinPack | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // A ref, not state: a second tap before the re-render must not start a second purchase.
  const busy = useRef(false);
  const [actionError, setActionError] = useState("");
  // Coins count up when a pack is credited (or down when spent).
  const coinsShown = useCountUp(
    wallet.wallet?.coins ?? 0,
    wallet.wallet !== null,
  );

  if (wallet.status === "loading") {
    return <LoadingState label="Opening the shop…" />;
  }
  if (wallet.status === "error" || !wallet.wallet) {
    return (
      <ErrorState
        emoji="expressionless"
        message="Could not load your bamboo."
        onRetry={wallet.reload}
      />
    );
  }
  const { bamboo, coins } = wallet.wallet;

  const run = async (id: string, action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setBusyId(id);
    setActionError("");
    try {
      await action();
    } catch (e) {
      setActionError(userMessage(e, "Something went wrong. Try again."));
    } finally {
      busy.current = false;
      setBusyId(null);
    }
  };

  // Hold the shown number until the claim resolves, then fly the bundles in and count up.
  const claim = async () => {
    fly.hold(bamboo);
    try {
      await wallet.claimDaily();
    } catch (e) {
      fly.release();
      throw e;
    }
    try {
      await fly.fly({
        from: claimRef,
        fromValue: bamboo,
        toValue: bamboo + DAILY_BAMBOO,
      });
    } catch {
      // The claim worked; only the animation failed, so just show the real balance.
      fly.release();
    }
  };

  // Bamboo bundles fly into the counter like the daily claim; lanterns and flutes just land in Treasures.
  const exchange = async (item: ExchangeItem) => {
    if (item.kind !== "bamboo") {
      await wallet.exchange(item.id);
      burst(item.kind);
      return;
    }
    fly.hold(bamboo);
    try {
      await wallet.exchange(item.id);
    } catch (e) {
      fly.release();
      throw e;
    }
    burst("bamboo");
    try {
      await fly.fly({
        from: { current: exchangeRefs.current[item.id] ?? null },
        fromValue: bamboo,
        toValue: bamboo + item.quantity,
      });
    } catch {
      fly.release();
    }
  };

  const pay = async () => {
    if (!pack) return;
    if (await purchase.start(pack.id)) setPack(null);
  };

  return (
    <ScrollView
      {...scrollTop.scrollProps}
      className="flex-1"
      contentContainerClassName="px-[18px]"
      contentContainerStyle={{
        paddingTop: scrollTop.pad(),
        paddingBottom: navHeight + 24,
      }}
    >
      <View className="mt-3 flex-row items-center justify-between gap-3">
        <BambooCounter link={false} />
        <Text className="flex-1 text-right text-caption font-bold text-muted">
          Test mode — no real money.
        </Text>
      </View>

      {purchase.notice ? (
        <Card className="mt-3 gap-2 rounded-[7px] p-4">
          <Text
            accessibilityRole="alert"
            className="text-label font-bold text-ink"
          >
            {purchase.notice}
          </Text>
          {purchase.awaiting ? (
            <Button
              label="Check again"
              loading={purchase.busy}
              onPress={() => void purchase.retry()}
              className={compact}
            />
          ) : null}
        </Card>
      ) : null}

      <View
        className="mt-3 rounded-[7px]"
        style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
      >
        <View className="overflow-hidden rounded-[7px] border-2 border-accent bg-paper">
          <SumiBackdrop />
          <Mist />
          <BambooCanopy />
          <View className="items-center gap-3 px-4 pb-4 pt-5">
            <View className="flex-row items-center gap-2">
              <MarketSeal />
              <Text
                accessibilityRole="header"
                className="text-heading font-extrabold text-ink"
              >
                Bamboo Market
              </Text>
            </View>
            <View className="flex-row flex-wrap items-center justify-center gap-x-6 gap-y-2">
              <View className="flex-row items-center gap-3">
                <CurrencyIcon kind="bamboo" size={ui(64)} />
                <View>
                  <Text
                    accessibilityLabel={`${bamboo} bamboo`}
                    className="text-title font-extrabold text-ink"
                  >
                    {bamboo}
                  </Text>
                  <Text className="text-caption text-muted">bamboo</Text>
                </View>
              </View>
              <View className="flex-row items-center gap-3">
                <CurrencyIcon kind="coin" size={ui(64)} />
                <View>
                  <Text
                    accessibilityLabel={`${coins} coins`}
                    className="text-title font-extrabold text-ink"
                  >
                    {coinsShown}
                  </Text>
                  <Text className="text-caption text-muted">coins</Text>
                </View>
              </View>
            </View>
            <View className="flex-row flex-wrap justify-center gap-2">
              <View className="flex-row items-center gap-1 rounded-full border border-accent bg-card px-3 py-1">
                <MaterialCommunityIcons
                  {...decorativeA11y}
                  name="star"
                  size={ui(16)}
                  color={colors.accent}
                />
                <Text className="shrink text-label font-bold text-ink">
                  Extra super-likes: {wallet.extraSuperLikes}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-full border border-accent bg-card px-3 py-1">
                <MaterialCommunityIcons
                  {...decorativeA11y}
                  name="undo-variant"
                  size={ui(16)}
                  color={colors.accent}
                />
                <Text className="shrink text-label font-bold text-ink">
                  Extra undos: {wallet.extraUndos}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-full border border-accent bg-card px-3 py-1">
                <CurrencyIcon kind="lantern" size={ui(20)} />
                <Text className="shrink text-label font-bold text-ink">
                  Lanterns: {wallet.lanterns}
                </Text>
              </View>
              <View className="flex-row items-center gap-1 rounded-full border border-accent bg-card px-3 py-1">
                <CurrencyIcon kind="flute" size={ui(20)} />
                <Text className="shrink text-label font-bold text-ink">
                  Flutes: {wallet.flutes}
                </Text>
              </View>
            </View>
            <Text className="text-center text-caption text-muted">
              Extras are used after your daily limit is reached.
            </Text>
          </View>
        </View>
      </View>

      {wallet.canClaim ? (
        <View
          className="mt-3 gap-2 rounded-[7px] border-2 border-accent bg-lacquer p-4"
          style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
        >
          <View className="flex-row items-center gap-3">
            <View
              {...decorativeA11y}
              className="h-11 w-11 items-center justify-center rounded-full border border-accent bg-lantern-glyph"
            >
              <Text className="text-seal-glyph font-extrabold text-lacquer">
                福
              </Text>
            </View>
            <View className="flex-1">
              <Text className="text-section font-extrabold text-lantern-glyph">
                Daily bamboo
              </Text>
              <Text className="text-caption text-lantern-glyph">
                Claim {DAILY_BAMBOO} free bamboo once a day.
              </Text>
            </View>
          </View>
          <View ref={claimRef} collapsable={false}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Claim ${DAILY_BAMBOO} bamboo`}
              accessibilityState={{
                disabled: busyId === "daily",
                busy: busyId === "daily",
              }}
              disabled={busyId === "daily"}
              onPress={() => void run("daily", claim)}
              className={`flex-row items-center justify-center gap-2 rounded-full bg-lantern-glyph active:opacity-80 ${compact}`}
            >
              <MaterialCommunityIcons
                {...decorativeA11y}
                name="gift-outline"
                size={ui(20)}
                color={colors.lacquer}
              />
              <Text className="text-button font-bold text-lacquer">
                Claim {DAILY_BAMBOO} bamboo
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View className={`mt-3 gap-1 ${paperCard}`}>
          <Text className="text-body font-extrabold text-ink">
            Daily bamboo
          </Text>
          <Text className="text-caption text-muted">
            You claimed today. Come back tomorrow
            {untilReset(wallet.wallet.nextDailyClaimAt)
              ? ` (in ${untilReset(wallet.wallet.nextDailyClaimAt)}).`
              : "."}
          </Text>
          {/* Kept mounted so the claim flight always has its start point. */}
          <View
            ref={claimRef}
            collapsable={false}
            className="mt-1 h-2 self-center"
          />
        </View>
      )}
      {actionError ? <FieldError>{actionError}</FieldError> : null}

      <SectionTitle>Exchange</SectionTitle>
      <View className="gap-3">
        {exchangeItems.map((item) => {
          const short = item.cost - coins;
          return (
            <View
              key={item.id}
              className={`gap-2 ${paperCard}`}
              style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
            >
              <View className="flex-row items-center gap-3">
                <CurrencyIcon
                  kind={item.kind}
                  size={ui(item.kind === "bamboo" ? 48 : 56)}
                />
                <View className="min-w-0 flex-1">
                  <Text className="text-body font-bold text-ink">
                    {exchangeLabel(item)}
                  </Text>
                  <Text className="text-caption text-muted">
                    {exchangeNote[item.kind]}
                  </Text>
                </View>
                <View
                  ref={(view) => {
                    exchangeRefs.current[item.id] = view;
                  }}
                  collapsable={false}
                >
                  <Button
                    shiny
                    variant="gold"
                    leading={<CurrencyIcon kind="coin" size={ui(24)} />}
                    label={`${item.cost}`}
                    accessibilityLabel={`Get ${exchangeLabel(item)} for ${item.cost} coins`}
                    disabled={short > 0}
                    loading={busyId === item.id}
                    onPress={() => void run(item.id, () => exchange(item))}
                    className={compact}
                  />
                </View>
              </View>
              {short > 0 ? (
                <Text className="text-caption text-muted">
                  Not enough coins: you need {short} more.
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      <SectionTitle>Spend</SectionTitle>
      <View className="gap-3">
        {shopItems.map((item) => {
          const short = item.cost - bamboo;
          return (
            <View
              key={item.id}
              className={`gap-2 ${paperCard}`}
              style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
            >
              <View className="flex-row items-center gap-3">
                <View
                  {...decorativeA11y}
                  className="h-10 w-10 items-center justify-center rounded-full bg-lacquer"
                >
                  <MaterialCommunityIcons
                    name={item.kind === "superLikes" ? "star" : "undo-variant"}
                    size={ui(22)}
                    color={colors.lanternGlyph}
                  />
                </View>
                <Text className="flex-1 text-body font-bold text-ink">
                  {itemLabel(item)}
                </Text>
                <Button
                  shiny
                  variant="gold"
                  leading={<CurrencyIcon kind="bamboo" size={ui(24)} />}
                  label={`${item.cost}`}
                  accessibilityLabel={`Buy ${itemLabel(item)} for ${item.cost} bamboo`}
                  disabled={short > 0}
                  loading={busyId === item.id}
                  onPress={() =>
                    void run(item.id, async () => {
                      // Hold the old number, then count it down once the purchase is through.
                      fly.hold(bamboo);
                      try {
                        await wallet.buy(item.id);
                      } catch (e) {
                        fly.release();
                        throw e;
                      }
                      fly.drain(bamboo, bamboo - item.cost);
                    })
                  }
                  className={compact}
                />
              </View>
              {short > 0 ? (
                <Text className="text-caption text-muted">
                  Not enough bamboo: you need {short} more.
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>

      <SectionTitle>Your treasures</SectionTitle>
      <Treasures />

      <SectionTitle>Get coins</SectionTitle>
      <View className="gap-3">
        {coinPacks.map((item) => {
          const best = item.tag === "Best value";
          return (
            <View key={item.id}>
              <View
                className={`flex-row items-center gap-3 rounded-[7px] bg-paper p-4 ${best ? "border-2 border-gold" : "border border-accent"}`}
                style={{
                  boxShadow: shadowStyle(
                    best ? colors.gold : colors.shadow,
                    best ? glowShadow : sectionShadow,
                  ),
                }}
              >
                <CurrencyIcon kind="coin" size={ui(72)} />
                <View className="flex-1 gap-1">
                  <Text className="text-heading font-extrabold text-ink">
                    {item.coins} coins
                  </Text>
                  {/* The best-value pack wears the "Best seller" sticker instead of a text tag. */}
                  {item.tag && !best ? (
                    <View className="self-start rounded-[3px] bg-lacquer px-2 py-[2px]">
                      <WaveText
                        text={item.tag}
                        className="text-meta font-extrabold text-lantern-glyph"
                      />
                    </View>
                  ) : null}
                </View>
                <Button
                  shiny
                  variant="gold"
                  label={formatPackPrice(item)}
                  accessibilityLabel={`Buy ${item.coins} coins for ${formatPackPrice(item)}`}
                  onPress={() => {
                    purchase.clearError();
                    setPack(item);
                  }}
                  className={compact}
                />
              </View>
              {best ? <BestSellerSticker /> : null}
            </View>
          );
        })}
      </View>

      <SectionTitle>Plans</SectionTitle>
      <View className="gap-3">
        {tierIds.map((id: TierId) => {
          const current = id === tier;
          return (
            <View
              key={id}
              className={`gap-2 rounded-[7px] bg-paper p-4 border-2 ${id === "premium" ? "border-gold" : id === "plus" ? "border-primary" : "border-border-strong"}`}
              style={{ boxShadow: shadowStyle(colors.shadow, sectionShadow) }}
            >
              <View className="flex-row items-center gap-2">
                <Text className="shrink text-section font-extrabold text-ink">
                  {tiers[id].name}
                </Text>
                <TierBadge tier={id} size="sm" />
                {current ? (
                  <View className="rounded-full bg-primary px-2 py-[2px]">
                    <Text className="text-meta font-extrabold text-on-primary">
                      Current
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text className="text-button font-bold text-ink">
                {formatPrice(id)}
              </Text>
              {monthlyBonus[id] > 0 ? (
                <Text className="text-caption text-muted">
                  +{monthlyBonus[id]} bamboo every month
                </Text>
              ) : null}
              {!current ? (
                <Button
                  shiny={id !== "free"}
                  variant={id === "free" ? "secondary" : "gold"}
                  label={
                    id === "free" ? "Switch to Free" : `Get ${tiers[id].name}`
                  }
                  onPress={() =>
                    id === "free"
                      ? router.push("/downgrade")
                      : router.push({
                          pathname: "/paywall",
                          params: { plan: id },
                        })
                  }
                  className={compact}
                />
              ) : null}
              {id === "plus" ? <BestSellerSticker side="right" /> : null}
            </View>
          );
        })}
      </View>

      <AppModal
        visible={pack !== null}
        onClose={() => setPack(null)}
        title={pack ? `Get ${pack.coins} coins?` : ""}
        primaryAction={{
          label: "Pay with Mollie (test)",
          onPress: () => void pay(),
          loading: purchase.busy,
        }}
        secondaryAction={{ label: "Cancel", onPress: () => setPack(null) }}
      >
        <View className="gap-3">
          <View className="rounded-md border-2 border-gold p-3">
            <Text className="text-body font-extrabold text-ink">
              Test mode — no real money
            </Text>
          </View>
          {pack ? (
            <Text className="text-body text-ink">
              {pack.coins} coins cost {formatPackPrice(pack)}. You pay on the
              Mollie test page; no real card is needed.
            </Text>
          ) : null}
          {purchase.error ? <FieldError>{purchase.error}</FieldError> : null}
        </View>
      </AppModal>
    </ScrollView>
  );
}
