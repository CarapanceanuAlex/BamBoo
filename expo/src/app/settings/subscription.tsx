import { useRouter } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";

import { userMessage } from "../../api";
import { AppModal } from "../../components/AppModal";
import { Card } from "../../components/Card";
import { FieldError } from "../../components/FieldError";
import { MenuRow } from "../../components/MenuRow";
import { SettingsScreen } from "../../components/SettingsScreen";
import { useSubscription } from "../../state/subscription";
import { formatPrice, limits, tiers } from "../../tiers";
import type { UsageKind } from "../../types";

const usageRows: { kind: UsageKind; label: string }[] = [
  { kind: "likes", label: "Likes today" },
  { kind: "superLikes", label: "Super-likes today" },
  { kind: "undos", label: "Undos today" },
];

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

// Demo subscription: current plan, renewal, usage, change or cancel. No real billing.
export default function SubscriptionScreen() {
  const router = useRouter();
  const { subscription, tier, status, reload, changeTier } = useSubscription();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const cancel = async () => {
    setBusy(true);
    setError("");
    try {
      await changeTier("free");
      setCancelOpen(false);
    } catch (e) {
      setError(userMessage(e, "Could not cancel. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SettingsScreen title="Your plan" status={status} onRetry={reload}>
      <Text className="text-caption font-bold text-muted">
        Test mode: no real payment is made.
      </Text>
      <Card className="gap-1 rounded-[7px] p-4">
        <Text className="text-section font-extrabold text-ink">
          {tiers[tier].name}
        </Text>
        <Text className="text-label text-muted">{formatPrice(tier)}</Text>
        <Text className="text-label text-ink">
          {subscription?.renewsAt
            ? `Renews on ${formatDate(subscription.renewsAt)}`
            : "No renewal: you are on the free plan."}
        </Text>
      </Card>
      {subscription ? (
        <Card className="gap-2 rounded-[7px] p-4">
          {usageRows.map(({ kind, label }) => {
            const max = limits[tier][kind];
            return (
              <View key={kind} className="flex-row items-center">
                <Text className="flex-1 text-label text-ink">{label}</Text>
                <Text className="text-label font-bold text-ink">
                  {subscription.usage[kind]} / {max ?? "unlimited"}
                </Text>
              </View>
            );
          })}
          <Text className="text-meta text-muted">
            Counters start over at midnight.
          </Text>
        </Card>
      ) : null}
      <Card className="rounded-[7px] px-4 py-1">
        <MenuRow
          icon="swap-horizontal"
          label={tier === "free" ? "See plans" : "Change plan"}
          onPress={() => router.push("/paywall")}
        />
        {tier !== "free" ? (
          <MenuRow
            icon="close-circle-outline"
            label="Cancel subscription"
            danger
            onPress={() => setCancelOpen(true)}
          />
        ) : null}
      </Card>
      <AppModal
        visible={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel subscription?"
        primaryAction={{
          label: "Cancel subscription",
          onPress: () => void cancel(),
          loading: busy,
        }}
        secondaryAction={{
          label: "Keep my plan",
          onPress: () => setCancelOpen(false),
        }}
      >
        <View className="gap-3">
          <Text className="text-body text-ink">
            You go back to the free plan right away. Demo: nothing is refunded
            because nothing was charged.
          </Text>
          {error ? <FieldError>{error}</FieldError> : null}
        </View>
      </AppModal>
    </SettingsScreen>
  );
}
