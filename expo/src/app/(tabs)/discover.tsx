import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { LoadingState } from "../../components/LoadingState";
import { FilterModal } from "../../components/FilterModal";
import { MatchModal } from "../../components/MatchModal";
import { FieldError } from "../../components/FieldError";
import { SwipeDeck } from "../../components/SwipeDeck";
import type { SwipeCardHandle } from "../../components/SwipeCard";
import { listDiscoverProfiles, userMessage } from "../../api";
import { defaultFilters, filtersActive, matchesFilters } from "../../filters";
import { useMatches } from "../../state/matches";
import { useSettings } from "../../state/settings";
import { useSwipeRequest } from "../../state/swipeRequest";
import { useAppTheme } from "../../theme";
import type { Match, Panda, SwipeDirection } from "../../types";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function DiscoverScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const {
    status: matchesStatus,
    reload: reloadMatches,
    addMatch,
    undoMatch,
    getMatch,
    getMessages,
    seenPandaIds,
    blockedPandaIds,
    passedPandaIds: passedIds,
    passPanda,
    unpassPanda,
    resetPassed,
    safetyError,
    dismissSafetyError,
  } = useMatches();
  const settings = useSettings();
  const { pendingSwipe, clearPendingSwipe } = useSwipeRequest();
  const focused = useIsFocused();
  const deckRef = useRef<SwipeCardHandle>(null);
  const [profiles, setProfiles] = useState<Panda[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Pandas whose like is still with the API: hidden so the card does not flash back.
  const [likingIds, setLikingIds] = useState<string[]>([]);
  const [likeError, setLikeError] = useState("");
  const [justMatched, setJustMatched] = useState<{
    match: Match;
    panda: Panda;
  } | null>(null);
  // Separate from justMatched so the name stays in the modal while it fades out.
  const [modalOpen, setModalOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  // One step back only: the last swipe, and the match it created if any.
  const [lastSwipe, setLastSwipe] = useState<{
    pandaId: string;
    matchId?: string;
  } | null>(null);
  // The undone panda goes back on top of the deck.
  const [returnedId, setReturnedId] = useState<string | null>(null);

  // An unblocked panda is missing from the list the API sent earlier, so fetch it again.
  const [blockedCount, setBlockedCount] = useState(blockedPandaIds.size);
  if (blockedPandaIds.size !== blockedCount) {
    setBlockedCount(blockedPandaIds.size);
    if (blockedPandaIds.size < blockedCount) setProfiles(null);
  }

  useEffect(() => {
    if (profiles !== null || loadFailed) return;
    let cancelled = false;
    listDiscoverProfiles()
      .then((list) => !cancelled && setProfiles(list))
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, [profiles, loadFailed]);
  // Filters are the saved discovery preferences, so a change here persists.
  const filters =
    settings.status === "ready" ? settings.preferences : defaultFilters;
  const saveFilters = (next: typeof filters) => {
    if (settings.status !== "ready") return;
    settings
      .updatePreferences(next)
      .catch((e) =>
        setLikeError(userMessage(e, "Could not save your filters.")),
      );
  };
  const loading =
    profiles === null ||
    matchesStatus === "loading" ||
    settings.status === "loading";
  const failed = loadFailed || matchesStatus === "error";
  const retry = () => {
    setLoadFailed(false);
    if (matchesStatus === "error") reloadMatches();
  };

  const available = (profiles ?? []).filter(
    (p) =>
      !seenPandaIds.has(p.id) &&
      !passedIds.includes(p.id) &&
      !likingIds.includes(p.id),
  );
  const deck = available
    .filter((p) => p.id === returnedId || matchesFilters(p, filters))
    .sort((a, b) => Number(b.id === returnedId) - Number(a.id === returnedId));
  const filtersActiveNow = filtersActive(filters);

  // Undo needs the match to still exist and no message sent in it.
  const lastMatch = lastSwipe?.matchId
    ? getMatch(lastSwipe.matchId)
    : undefined;
  // A pass is undoable only while it still stands: Start over and blocking both void it.
  const canUndo =
    lastSwipe !== null &&
    !blockedPandaIds.has(lastSwipe.pandaId) &&
    (lastSwipe.matchId
      ? lastMatch !== undefined &&
        !getMessages(lastMatch.id).some((m) => m.sender === "me")
      : passedIds.includes(lastSwipe.pandaId));

  const handleSwiped = useCallback(
    (panda: Panda, direction: SwipeDirection) => {
      setReturnedId(null);
      setLikeError("");
      if (direction === "pass") {
        passPanda(panda.id);
        setLastSwipe({ pandaId: panda.id });
        return;
      }
      setLikingIds((prev) => [...prev, panda.id]);
      addMatch(panda.id, { superLike: direction === "superlike" })
        .then((match) => {
          if (!match) return;
          setLastSwipe({ pandaId: panda.id, matchId: match.id });
          setJustMatched({ match, panda });
          setModalOpen(true);
        })
        // The like did not go through: the card returns to the deck.
        .catch((e) =>
          setLikeError(userMessage(e, "Could not send your like. Try again.")),
        )
        .finally(() =>
          setLikingIds((prev) => prev.filter((id) => id !== panda.id)),
        );
    },
    [addMatch, passPanda],
  );

  const handleUndo = () => {
    if (!lastSwipe || !canUndo) return;
    if (lastSwipe.matchId) undoMatch(lastSwipe.matchId);
    else unpassPanda(lastSwipe.pandaId);
    setReturnedId(lastSwipe.pandaId);
    setLastSwipe(null);
  };

  // A choice made on the profile page runs once this screen is back in front.
  const pendingPanda = pendingSwipe
    ? deck.find((p) => p.id === pendingSwipe.pandaId)
    : undefined;
  const topId = deck[0]?.id;
  useEffect(() => {
    if (!focused || !pendingSwipe) return;
    // Only a panda gone from the deck drops the request; the top card animates, others commit directly.
    if (pendingPanda?.id === topId) {
      deckRef.current?.swipe(pendingSwipe.direction);
    } else if (pendingPanda) {
      // Deferred: the lint rule bans setState straight in an effect body.
      const { direction } = pendingSwipe;
      queueMicrotask(() => handleSwiped(pendingPanda, direction));
    }
    clearPendingSwipe();
  }, [
    focused,
    pendingSwipe,
    pendingPanda,
    topId,
    handleSwiped,
    clearPendingSwipe,
  ]);

  return (
    <View className="flex-1 px-6" style={{ paddingBottom: navHeight + 16 }}>
      <View className="mt-3 flex-row justify-end">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={filtersActiveNow ? "Filters, active" : "Filters"}
          onPress={() => setFilterOpen(true)}
          className="h-11 w-11 items-center justify-center rounded-full border-2 border-primary bg-card active:opacity-80"
        >
          <MaterialCommunityIcons
            name="tune-variant"
            size={22}
            color={colors.primary}
          />
          {filtersActiveNow ? (
            <View className="absolute right-0 top-0 h-3 w-3 rounded-full bg-danger" />
          ) : null}
        </Pressable>
      </View>
      {likeError ? (
        <View className="items-center pt-2">
          <FieldError>{likeError}</FieldError>
        </View>
      ) : null}
      {settings.status === "error" ? (
        <View className="flex-row items-center justify-center gap-2 pt-2">
          <FieldError>Your saved filters could not be loaded.</FieldError>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry"
            onPress={settings.reload}
            className="min-h-11 justify-center px-2 active:opacity-80"
          >
            <Text className="text-[13px] font-bold text-primary">Retry</Text>
          </Pressable>
        </View>
      ) : null}
      {safetyError ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss error"
          onPress={dismissSafetyError}
          className="items-center pt-2"
        >
          <FieldError>{safetyError}</FieldError>
        </Pressable>
      ) : null}
      <View className="mt-2 flex-1">
        {failed ? (
          <ErrorState
            className="flex-1 justify-center p-7"
            message="Profiles could not be loaded."
            onRetry={retry}
          />
        ) : loading ? (
          <LoadingState />
        ) : deck.length === 0 ? (
          available.length > 0 ? (
            <EmptyState
              className="flex-1 justify-center p-7"
              emoji="pleading"
              title="No pandas match your filters"
              message="Try widening your filters to see more profiles."
              action={{
                label: "Clear filters",
                onPress: () => saveFilters(defaultFilters),
              }}
            />
          ) : (
            <EmptyState
              className="flex-1 justify-center p-7"
              emoji="concerned_sad"
              title="No more pandas nearby"
              message="Check back later for new profiles."
              // Matched and unmatched pandas never come back, so only offer this when something was passed.
              action={
                passedIds.length > 0
                  ? { label: "Start over", onPress: resetPassed }
                  : undefined
              }
            />
          )
        ) : (
          <SwipeDeck
            ref={deckRef}
            pandas={deck}
            onSwiped={handleSwiped}
            onOpenProfile={(panda) =>
              router.push({
                pathname: "/profile",
                params: { id: panda.id, from: "discover" },
              })
            }
            onUndo={handleUndo}
            canUndo={canUndo}
          />
        )}
      </View>
      <FilterModal
        visible={filterOpen}
        filters={filters}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          saveFilters(next);
          setFilterOpen(false);
        }}
      />
      <MatchModal
        visible={modalOpen}
        panda={justMatched?.panda ?? null}
        superLike={justMatched?.match.superLike === true}
        onClose={() => setModalOpen(false)}
        onSendMessage={() => {
          if (!justMatched) return;
          setModalOpen(false);
          router.push({
            pathname: "/chat/[id]",
            params: { id: justMatched.match.id },
          });
        }}
      />
    </View>
  );
}
