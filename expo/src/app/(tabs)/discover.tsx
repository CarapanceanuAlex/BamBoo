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
import { useSwipeBursts } from "../../components/SwipeBurst";
import { SwipeDeck } from "../../components/SwipeDeck";
import type { SwipeCardHandle } from "../../components/SwipeCard";
import {
  limitPerk,
  listDiscoverProfiles,
  undoSwipe,
  userMessage,
} from "../../api";
import { BambooCounter } from "../../components/BambooCounter";
import { deckWithAds, type DeckItem } from "../../deckAds";
import { defaultFilters, filtersActive, matchesFilters } from "../../filters";
import { useMatches } from "../../state/matches";
import { useSession } from "../../state/session";
import { useSettings } from "../../state/settings";
import { useSubscription } from "../../state/subscription";
import { useSwipeRequest } from "../../state/swipeRequest";
import { tierHasPerk } from "../../tiers";
import { useAppTheme } from "../../theme";
import type { Match, Panda, Perk, SwipeDirection } from "../../types";
import { useSceneTop } from "../../components/PushedScene";
import { useBottomNavHeight } from "../../components/BottomNav";

export default function DiscoverScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  // Clears the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const sceneTop = useSceneTop();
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
  const { getApiAccessToken } = useSession();
  const plan = useSubscription();
  const { refresh: refreshPlan } = plan;
  // A limit hit opens the paywall on that perk; the card stays.
  const openPaywall = useCallback(
    (perk: Perk) => router.push({ pathname: "/paywall", params: { perk } }),
    [router],
  );
  const { pendingSwipe, clearPendingSwipe } = useSwipeRequest();
  const focused = useIsFocused();
  const deckRef = useRef<SwipeCardHandle>(null);
  const bursts = useSwipeBursts();
  const [profiles, setProfiles] = useState<Panda[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Pandas whose like is still with the API: hidden so the card does not flash back.
  const [likingIds, setLikingIds] = useState<string[]>([]);
  // Liked without a match yet (they have not liked back): no match hides them, so this does.
  const [likedIds, setLikedIds] = useState<string[]>([]);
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
    // Cards swiped before this one, so an undo puts the ads back where they were.
    slot?: number;
  } | null>(null);
  // Cards swiped off this deck, ads included: keeps each card's slot (and so the ads) stable as the deck shrinks.
  const [consumed, setConsumed] = useState(0);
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
    getApiAccessToken()
      .then(listDiscoverProfiles)
      .then((list) => !cancelled && setProfiles(list))
      .catch(() => !cancelled && setLoadFailed(true));
    return () => {
      cancelled = true;
    };
  }, [profiles, loadFailed, getApiAccessToken]);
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
      !likingIds.includes(p.id) &&
      !likedIds.includes(p.id),
  );
  const deck = available
    .filter((p) => p.id === returnedId || matchesFilters(p, filters))
    .sort((a, b) => Number(b.id === returnedId) - Number(a.id === returnedId));
  const showAds = plan.status === "ready" && !tierHasPerk(plan.tier, "noAds");
  const items = deckWithAds(deck, { enabled: showAds, consumed });
  const filtersActiveNow = filtersActive(filters);

  // Undo needs the match to still exist and no message sent in it.
  const lastMatch = lastSwipe?.matchId
    ? getMatch(lastSwipe.matchId)
    : undefined;
  // A pass is undoable only while it still stands: Start over and blocking both void it.
  // A ref too: a second tap can land before the state renders, and each undo call is charged.
  const undoing = useRef(false);
  const [undoBusy, setUndoBusy] = useState(false);
  const canUndo =
    !undoBusy &&
    lastSwipe !== null &&
    !blockedPandaIds.has(lastSwipe.pandaId) &&
    (lastSwipe.matchId
      ? lastMatch !== undefined &&
        !getMessages(lastMatch.id).some((m) => m.sender === "me")
      : passedIds.includes(lastSwipe.pandaId));

  const handleSwiped = useCallback(
    (panda: Panda, direction: SwipeDirection, slot?: number) => {
      setReturnedId(null);
      setLikeError("");
      if (direction === "pass") {
        void passPanda(panda.id).catch((error) =>
          setLikeError(userMessage(error, "Could not save your pass.")),
        );
        setLastSwipe({ pandaId: panda.id, slot });
        return;
      }
      // Until the like settles, undo must not reach back to the swipe before it.
      setLastSwipe(null);
      setLikingIds((prev) => [...prev, panda.id]);
      addMatch(panda.id, { superLike: direction === "superlike" })
        .then((match) => {
          if (!match) {
            setLikedIds((prev) => [...prev, panda.id]);
            return;
          }
          setLastSwipe({
            pandaId: panda.id,
            matchId: match.id,
            slot,
          });
          setJustMatched({ match, panda });
          setModalOpen(true);
        })
        // The like did not go through: the card returns to the deck, and so does its slot, so ads don't shift.
        .catch((e) => {
          if (slot !== undefined) setConsumed((c) => Math.max(0, c - 1));
          const perk = limitPerk(e);
          if (perk) openPaywall(perk);
          else
            setLikeError(
              userMessage(e, "Could not send your like. Try again."),
            );
        })
        .finally(() => {
          setLikingIds((prev) => prev.filter((id) => id !== panda.id));
          // The server counts likes, so the remaining counts are read again.
          void refreshPlan();
        });
    },
    [addMatch, passPanda, openPaywall, refreshPlan],
  );

  // The deck's swipes: an ad never likes, uses a limit or can be undone. Swiping it right opens the Shop (which also
  // lists the plans); left or up just dismisses it. A panda goes on to handleSwiped.
  const handleItemSwiped = (item: DeckItem, direction: SwipeDirection) => {
    setConsumed((c) => c + 1);
    if (item.kind === "panda") {
      handleSwiped(item.panda, direction, consumed);
      return;
    }
    if (direction === "like") router.navigate("/shop");
  };

  // A card at its limit snaps back instead of flying off (drag, buttons and profile choices alike).
  const lockedDirections = (["like", "superlike"] as const).filter((d) =>
    plan.blockedPerk(d),
  );
  const handleBlocked = (direction: SwipeDirection) => {
    const perk = plan.blockedPerk(direction);
    if (perk) openPaywall(perk);
  };

  const handleUndo = async () => {
    if (!lastSwipe || !canUndo || undoing.current) return;
    if (plan.left("undos") === 0) {
      openPaywall("undos");
      return;
    }
    undoing.current = true;
    setUndoBusy(true);
    try {
      await undoSwipe(lastSwipe.pandaId, await getApiAccessToken());
    } catch (e) {
      const perk = limitPerk(e);
      if (perk) openPaywall(perk);
      else setLikeError(userMessage(e, "Could not undo. Try again."));
      return;
    } finally {
      undoing.current = false;
      setUndoBusy(false);
      void refreshPlan();
    }
    if (lastSwipe.matchId) undoMatch(lastSwipe.matchId);
    else unpassPanda(lastSwipe.pandaId);
    if (lastSwipe.slot !== undefined) setConsumed(lastSwipe.slot);
    setReturnedId(lastSwipe.pandaId);
    setLastSwipe(null);
  };

  // A choice made on the profile page runs once this screen is back in front.
  const pendingPanda = pendingSwipe
    ? deck.find((p) => p.id === pendingSwipe.pandaId)
    : undefined;
  const topId = items[0]?.kind === "panda" ? items[0].panda.id : undefined;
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
    <View
      className="flex-1 px-6"
      // Tabs reserve the top strip themselves (see RootScene); Discover doesn't scroll, so it just pads.
      style={{ paddingTop: sceneTop, paddingBottom: navHeight + 16 }}
    >
      <View className="mt-3 flex-row items-center justify-between gap-3">
        <BambooCounter />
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
            <Text className="text-caption font-bold text-primary">Retry</Text>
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
            items={items}
            onSwiped={handleItemSwiped}
            onOpenProfile={(panda) =>
              router.push({
                pathname: "/profile",
                params: { id: panda.id, from: "discover" },
              })
            }
            onUndo={() => void handleUndo()}
            canUndo={canUndo}
            lockedDirections={lockedDirections}
            onBlocked={handleBlocked}
            onBurst={bursts.fire}
            superLikesLeft={plan.left("superLikes")}
            undosLeft={plan.left("undos")}
          />
        )}
        {bursts.layer}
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
