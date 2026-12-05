import { useRouter } from "expo-router";
import { Text, View } from "react-native";

import { Card } from "../../components/Card";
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
  const { subscription, tier, status, reload } = useSubscription();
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
            onPress={() => router.push("/downgrade")}
          />
        ) : null}
      </Card>
    </SettingsScreen>
  );
}
