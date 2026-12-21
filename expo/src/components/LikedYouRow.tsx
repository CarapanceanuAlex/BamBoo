import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { getLikesReceived } from "../api";
import { useMatches } from "../state/matches";
import { useSession } from "../state/session";
import { useSubscription } from "../state/subscription";
import { useWallet } from "../state/wallet";
import { isFluteActive } from "../shop";
import { tierHasPerk } from "../tiers";
import { useAppTheme } from "../theme";
import type { LikesReceived } from "../types";
import { Card } from "./Card";
import { decorativeA11y } from "./Decor";

const AVATAR = 44;

// Teaser at the top of Matches: who liked you. Free sees placeholders and a count; paid plans, or a playing flute, open the list.
export function LikedYouRow() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const { tier } = useSubscription();
  // A new match changes who is left, so the count is read again.
  const { matches, blockedPandaIds } = useMatches();
  const { getApiAccessToken } = useSession();
  const [likes, setLikes] = useState<LikesReceived | null>(null);
  const { wallet, flutes } = useWallet();
  const until = wallet?.likesUnlockedUntil ?? null;
  const [now, setNow] = useState(() => new Date());
  // Re-check when a flute runs out, so the list locks again without a reload.
  useEffect(() => {
    if (!until) return;
    const wait = new Date(until).getTime() - Date.now() + 500;
    const timer = setTimeout(() => setNow(new Date()), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [until]);
  const unlocked =
    tierHasPerk(tier, "whoLikedYou") || isFluteActive(until, now);

  useEffect(() => {
    let cancelled = false;
    getApiAccessToken()
      .then(getLikesReceived)
      .then((result) => !cancelled && setLikes(result))
      .catch(() => !cancelled && setLikes(null));
    return () => {
      cancelled = true;
    };
  }, [
    tier,
    matches.length,
    blockedPandaIds.size,
    until,
    now,
    getApiAccessToken,
  ]);

  if (!likes || likes.count === 0) return null;
  const label = `${likes.count} ${likes.count === 1 ? "panda" : "pandas"} liked you`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unlocked
          ? label
          : flutes > 0
            ? `${label}. Use a flute to see them`
            : `${label}. Upgrade to see who`
      }
      className="mb-5 active:opacity-80"
      onPress={() =>
        unlocked
          ? router.push("/likes")
          : flutes > 0
            ? router.push("/shop")
            : router.push({
                pathname: "/paywall",
                params: { perk: "whoLikedYou" },
              })
      }
    >
      <Card className="flex-row items-center gap-3 rounded-[7px] p-3">
        {/* Placeholders, not photos: Unsplash photos only show with their credit. */}
        <View {...decorativeA11y} className="flex-row">
          {Array.from({ length: Math.min(likes.count, 4) }, (_, index) => (
            <View
              key={index}
              className="items-center justify-center rounded-full border-2 border-card bg-ink"
              style={{
                width: AVATAR,
                height: AVATAR,
                marginLeft: index === 0 ? 0 : -14,
              }}
            >
              <MaterialCommunityIcons
                name={unlocked ? "heart" : "account"}
                size={22}
                color={colors.card}
              />
            </View>
          ))}
        </View>
        <View className="min-w-0 flex-1">
          <Text className="text-body font-extrabold text-ink">{label}</Text>
          <Text className="text-caption text-muted">
            {unlocked
              ? "See who and like back"
              : flutes > 0
                ? "Use a flute to see them"
                : "Upgrade to see who"}
          </Text>
        </View>
        <MaterialCommunityIcons
          name={unlocked ? "chevron-right" : "lock"}
          size={22}
          color={unlocked ? colors.muted : colors.gold}
        />
      </Card>
    </Pressable>
  );
}
