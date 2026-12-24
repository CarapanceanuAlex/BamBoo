import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Text, View } from "react-native";

import { getMyEarnings } from "../api";
import { Card } from "../components/Card";
import { CurrencyIcon } from "../components/Decor";
import { EmptyState } from "../components/EmptyState";
import { SettingsScreen } from "../components/SettingsScreen";
import { useMood } from "../state/mood";
import { useSession } from "../state/session";
import { useWallet } from "../state/wallet";
import { useAppTheme } from "../theme";
import type { CreatorEarnings } from "../types";

// What my coin-priced Bamboon posts earned; `?post=<id>` highlights one row.
export default function EarningsScreen() {
  const router = useRouter();
  const { post } = useLocalSearchParams<{ post?: string }>();
  const { refresh } = useWallet();
  const { getApiAccessToken } = useSession();
  // A post published from here belongs in the list.
  const { createdCount } = useMood();
  const { ui } = useAppTheme();
  const [earnings, setEarnings] = useState<CreatorEarnings | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getApiAccessToken()
      .then(getMyEarnings)
      .then((result) => {
        if (cancelled) return;
        setEarnings(result);
        // The fan unlocks were credited to the wallet by this call, so the coin counter catches up.
        void refresh();
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [reloadKey, createdCount, refresh, getApiAccessToken]);

  return (
    <SettingsScreen
      title="Creator earnings"
      status={failed ? "error" : earnings ? "ready" : "loading"}
      onRetry={() => {
        setFailed(false);
        setReloadKey((key) => key + 1);
      }}
    >
      {earnings ? (
        <>
          <Card className="items-center gap-1 rounded-[7px] p-4">
            <View className="flex-row items-center gap-2">
              <CurrencyIcon kind="coin" size={ui(32)} />
              <Text className="text-title font-extrabold text-ink">
                {earnings.totalCoins} coins
              </Text>
            </View>
            <Text className="text-body text-muted">
              You keep {earnings.sharePercent}% of every unlock.
            </Text>
          </Card>
          {earnings.posts.length === 0 ? (
            <EmptyState
              emoji="pleading"
              title="No paywalled posts yet"
              message="Put a coin price on a post and its unlocks show up here."
              action={{
                label: "New post",
                onPress: () => router.push("/new-post"),
              }}
            />
          ) : (
            earnings.posts.map((p) => (
              <View
                key={p.postId}
                accessibilityState={{ selected: p.postId === post }}
                className={`flex-row items-center gap-3 rounded-[7px] border-2 bg-card p-3 ${p.postId === post ? "border-primary" : "border-border"}`}
              >
                {p.photoUrl ? (
                  <Image
                    accessibilityIgnoresInvertColors
                    source={{ uri: p.photoUrl }}
                    style={{ width: ui(56), height: ui(56), borderRadius: 6 }}
                  />
                ) : null}
                <View className="flex-1">
                  <Text
                    numberOfLines={1}
                    className="text-body font-bold text-ink"
                  >
                    {p.caption || "Photo post"}
                  </Text>
                  <Text className="text-caption text-muted">
                    {p.coinPrice} coins · {p.unlocks}{" "}
                    {p.unlocks === 1 ? "unlock" : "unlocks"}
                  </Text>
                </View>
                <View
                  accessible
                  accessibilityLabel={`Earned ${p.coins} coins`}
                  className="flex-row items-center gap-1"
                >
                  <CurrencyIcon kind="coin" size={ui(18)} />
                  <Text className="text-body font-extrabold text-ink">
                    {p.coins}
                  </Text>
                </View>
              </View>
            ))
          )}
          <Text className="text-caption text-muted">
            Plan-only posts earn no coins.
          </Text>
        </>
      ) : null}
    </SettingsScreen>
  );
}
