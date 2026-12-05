import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { ChatOptionsModal } from "../components/ChatOptionsModal";
import { EmptyState } from "../components/EmptyState";
import { PandaCard } from "../components/PandaCard";
import { useScrollUnderTop } from "../components/PushedScene";
import { withMyDistance } from "../api";
import { getPandaById } from "../data";
import { useMatches } from "../state/matches";
import { useSubscription } from "../state/subscription";
import { useSwipeRequest } from "../state/swipeRequest";
import { useAppTheme } from "../theme";
import type { SwipeDirection } from "../types";

// Where the profile was opened from; decides the buttons and where a block leads.
type ProfileSource = "discover" | "chat";

const actionLayout =
  "min-h-[52px] flex-1 flex-row items-center justify-center gap-2 py-3";

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const scrollTop = useScrollUnderTop();
  const { colors, ui } = useAppTheme();
  const { blockPanda, blockedPandaIds } = useMatches();
  const { requestSwipe } = useSwipeRequest();
  const { blockedPerk } = useSubscription();
  const params = useLocalSearchParams<{ id?: string; from?: string }>();
  // Params can arrive as string[] or be missing; normalise to one string.
  const pandaId = Array.isArray(params.id) ? params.id[0] : params.id;
  const fromParam = Array.isArray(params.from) ? params.from[0] : params.from;
  const from: ProfileSource | undefined =
    fromParam === "discover" || fromParam === "chat" ? fromParam : undefined;
  // A blocked panda counts as gone, even through a stale link or stack entry.
  const found =
    pandaId && !blockedPandaIds.has(pandaId)
      ? getPandaById(pandaId)
      : undefined;
  const panda = found && withMyDistance(found);
  const [menuOpen, setMenuOpen] = useState(false);
  // Deep links have no history, so fall back to the discover tab.
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/discover");

  // The chat underneath loses its match when blocking, so leave both for Matches.
  const leaveAfterBlock = () =>
    from === "chat" ? router.dismissTo("/matches") : goBack();

  const swipe = (direction: SwipeDirection) => {
    if (!panda) return;
    // At a limit the profile stays and the paywall opens.
    const perk = blockedPerk(direction);
    if (perk) {
      router.push({ pathname: "/paywall", params: { perk } });
      return;
    }
    requestSwipe(panda.id, direction);
    goBack();
  };

  return (
    // No bottom nav here, so only the safe area is reserved.
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      {/* Header and card scroll together, so the page runs up under the faded top strip (see TopFade). */}
      <ScrollView
        {...scrollTop.scrollProps}
        className="flex-1"
        contentContainerClassName="flex-grow"
        contentContainerStyle={{ paddingTop: scrollTop.pad() }}
      >
        <View className="mb-3 mt-3 h-11 flex-row items-center gap-1">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={goBack}
            className="-ml-2 h-11 w-11 items-center justify-center active:opacity-80"
          >
            <MaterialCommunityIcons
              name="arrow-left"
              size={ui(26)}
              color={colors.primary}
            />
          </Pressable>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            className="flex-1 text-title font-extrabold text-ink"
          >
            {panda?.name ?? "Profile"}
          </Text>
          {panda ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More options"
              hitSlop={8}
              onPress={() => setMenuOpen(true)}
              className="-mr-2 h-11 w-11 items-center justify-center active:opacity-80"
            >
              <MaterialCommunityIcons
                name="dots-horizontal"
                size={ui(26)}
                color={colors.primary}
              />
            </Pressable>
          ) : null}
        </View>
        {panda ? (
          <PandaCard panda={panda} />
        ) : (
          <EmptyState
            emoji="confused"
            title="Profile not found"
            message="This panda's profile is not available."
          />
        )}
      </ScrollView>
      {panda && from === "discover" ? (
        <View className="mt-4 flex-row gap-3">
          <Button
            variant="secondary"
            icon="close"
            label="Pass"
            onPress={() => swipe("pass")}
            className={actionLayout}
          />
          <Button
            icon="heart"
            label="Like"
            onPress={() => swipe("like")}
            className={actionLayout}
          />
          <Button
            variant="secondary"
            icon="star"
            label="Super-like"
            onPress={() => swipe("superlike")}
            className={actionLayout}
          />
        </View>
      ) : null}
      {panda ? (
        <ChatOptionsModal
          visible={menuOpen}
          name={panda.name}
          onClose={() => setMenuOpen(false)}
          onReport={() =>
            router.push({
              pathname: "/report",
              params: {
                id: panda.id,
                from: "profile",
                ...(from ? { profileFrom: from } : {}),
              },
            })
          }
          onBlock={() => {
            setMenuOpen(false);
            blockPanda(panda.id);
            leaveAfterBlock();
          }}
        />
      ) : null}
    </View>
  );
}
