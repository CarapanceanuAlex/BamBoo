import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { userMessage } from "../../api";
import { AppModal } from "../../components/AppModal";
import { useBottomNavHeight } from "../../components/BottomNav";
import { BambooCounter } from "../../components/BambooCounter";
import { Button } from "../../components/Button";
import { Card } from "../../components/Card";
import {
  CurrencyIcon,
  decorativeA11y,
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
  bambooPacks,
  DAILY_BAMBOO,
  formatPackPrice,
  monthlyBonus,
  shopItems,
} from "../../shop";
import { shadowStyle, useAppTheme } from "../../theme";
import { formatPrice, tierIds, tiers } from "../../tiers";
import type { BambooPack, ShopItem, TierId } from "../../types";

const itemLabel = (item: ShopItem) =>
  `${item.quantity} extra ${item.kind === "superLikes" ? "super-like" : "undo"}${item.quantity > 1 ? "s" : ""}`;

const sectionShadow = { y: 5, blur: 9, opacity: 0.1 };
// Small buttons keep the 44px target.
const compact =
  "min-h-[44px] min-w-[96px] flex-row items-center justify-center gap-2 px-4 py-2";

function SectionTitle({ children }: { children: string }) {
  return (
    <Text
      accessibilityRole="header"
      className="mb-3 mt-7 text-section font-extrabold text-ink"
    >
      {children}
    </Text>
  );
}

export default function ShopScreen() {
  const { colors, ui } = useAppTheme();
  const router = useRouter();
  const navHeight = useBottomNavHeight();
  const params = useLocalSearchParams<{ payment?: string }>();
  const wallet = useWallet();
  const fly = useBambooFly();
  const claimRef = useRef<View>(null);
  // The card of the pack being bought; null on the web resume, so bundles start mid-screen.
  const packRef = useRef<View>(null);
  const { tier } = useSubscription();
  const purchase = usePackPurchase(params.payment === "pending", packRef);
  const [pack, setPack] = useState<BambooPack | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  // A ref, not state: a second tap before the re-render must not start a second purchase.
  const busy = useRef(false);
  const [actionError, setActionError] = useState("");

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
  const { bamboo } = wallet.wallet;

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

  const pay = async () => {
    if (!pack) return;
    if (await purchase.start(pack.id)) setPack(null);
  };

  return (
    <ScrollView
      className="flex-1"
      contentContainerClassName="px-[18px]"
      contentContainerStyle={{ paddingBottom: navHeight + 24 }}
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
        <Card className="gap-3 rounded-[7px] p-4">
          <View className="flex-row items-center gap-3">
            <CurrencyIcon kind="bamboo" size={ui(48)} />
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
          <View className="flex-row gap-4">
            <Text className="text-label font-bold text-ink">
              Extra super-likes: {wallet.extraSuperLikes}
            </Text>
            <Text className="text-label font-bold text-ink">
              Extra undos: {wallet.extraUndos}
            </Text>
          </View>
          <Text className="text-caption text-muted">
            Extras are used after your daily limit is reached.
          </Text>
        </Card>
      </View>

      <Card className="mt-3 gap-2 rounded-[7px] p-4">
        <Text className="text-body font-extrabold text-ink">Daily bamboo</Text>
        <Text className="text-caption text-muted">
          {wallet.canClaim
            ? `Claim ${DAILY_BAMBOO} free bamboo once a day.`
            : "You claimed today. Come back tomorrow."}
        </Text>
        <View ref={claimRef} collapsable={false}>
          <Button
            icon="gift-outline"
            label={
              wallet.canClaim
                ? `Claim ${DAILY_BAMBOO} bamboo`
                : "Come back tomorrow"
            }
            disabled={!wallet.canClaim}
            loading={busyId === "daily"}
            onPress={() => void run("daily", claim)}
            className={compact}
          />
        </View>
      </Card>
      {actionError ? <FieldError>{actionError}</FieldError> : null}

      <SectionTitle>Spend</SectionTitle>
      <View className="gap-3">
        {shopItems.map((item) => {
          const short = item.cost - bamboo;
          return (
            <Card key={item.id} className="gap-2 rounded-[7px] p-4">
              <View className="flex-row items-center gap-3">
                <MaterialCommunityIcons
                  {...decorativeA11y}
                  name={item.kind === "superLikes" ? "star" : "undo-variant"}
                  size={24}
                  color={colors.accent}
                />
                <Text className="flex-1 text-body font-bold text-ink">
                  {itemLabel(item)}
                </Text>
                <Button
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
            </Card>
          );
        })}
      </View>

      <SectionTitle>Get bamboo</SectionTitle>
      <View className="gap-3">
        {bambooPacks.map((item) => (
          <View
            key={item.id}
            ref={item.id === pack?.id ? packRef : undefined}
            collapsable={false}
          >
            <Card className="flex-row items-center gap-3 rounded-[7px] p-4">
              <CurrencyIcon kind="coin" size={ui(56)} />
              <View className="flex-1 gap-1">
                <Text className="text-body font-extrabold text-ink">
                  {item.bamboo} bamboo
                </Text>
                {item.tag ? (
                  <View className="self-start rounded-full bg-primary px-2 py-[2px]">
                    <Text className="text-meta font-extrabold text-on-primary">
                      {item.tag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Button
                variant="gold"
                label={formatPackPrice(item)}
                accessibilityLabel={`Buy ${item.bamboo} bamboo for ${formatPackPrice(item)}`}
                onPress={() => {
                  purchase.clearError();
                  setPack(item);
                }}
                className={compact}
              />
            </Card>
          </View>
        ))}
      </View>

      <SectionTitle>Plans</SectionTitle>
      <View className="gap-3">
        {tierIds.map((id: TierId) => {
          const current = id === tier;
          return (
            <Card key={id} className="gap-2 rounded-[7px] p-4">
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
                  variant={id === "free" ? "secondary" : "gold"}
                  label={
                    id === "free" ? "Switch to Free" : `Get ${tiers[id].name}`
                  }
                  onPress={() =>
                    router.push({ pathname: "/paywall", params: { plan: id } })
                  }
                  className={compact}
                />
              ) : null}
            </Card>
          );
        })}
      </View>

      <AppModal
        visible={pack !== null}
        onClose={() => setPack(null)}
        title={pack ? `Get ${pack.bamboo} bamboo?` : ""}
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
              {pack.bamboo} bamboo costs {formatPackPrice(pack)}. You pay on the
              Mollie test page; no real card is needed.
            </Text>
          ) : null}
          {purchase.error ? <FieldError>{purchase.error}</FieldError> : null}
        </View>
      </AppModal>
    </ScrollView>
  );
}
