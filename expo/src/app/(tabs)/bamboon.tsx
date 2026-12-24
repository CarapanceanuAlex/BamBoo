import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import { BambooCounter } from "../../components/BambooCounter";
import { decorativeA11y } from "../../components/Decor";
import { EmptyState } from "../../components/EmptyState";
import { ErrorState } from "../../components/ErrorState";
import { LoadingState } from "../../components/LoadingState";
import { MoodCommentsSheet } from "../../components/MoodCommentsSheet";
import { MoodReel } from "../../components/MoodReel";
import { OwnPostMenu } from "../../components/OwnPostMenu";
import { useBottomNavHeight } from "../../components/BottomNav";
import { useSceneTop } from "../../components/PushedScene";
import { isPageActive, pageAfterChange, pageIndex } from "../../moodReels";
import { useMood } from "../../state/mood";
import { useAppTheme } from "../../theme";

// BamBOOning: creators' posts as full-page reels you swipe through, one per page; some are locked behind a plan or coins.
export default function MoodScreen() {
  // Pages end above the absolutely positioned bottom nav, whatever the safe-area inset.
  const navHeight = useBottomNavHeight();
  const router = useRouter();
  const { colors, ui } = useAppTheme();
  const sceneTop = useSceneTop();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const { posts, status, reload, createdCount } = useMood();
  const pager = useRef<ScrollView>(null);
  const [current, setCurrent] = useState(0);
  // The post whose comments sheet is open over the reel (the reel stays mounted and playing).
  const [commentsFor, setCommentsFor] = useState<string | null>(null);
  // The post whose delete menu is open (one of mine).
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // A post of mine was just published: it is the first page, so show it.
  const [seenCreated, setSeenCreated] = useState(createdCount);
  if (seenCreated !== createdCount) {
    setSeenCreated(createdCount);
    setCurrent(0);
  }
  useEffect(() => {
    pager.current?.scrollTo({ y: 0, animated: false });
  }, [createdCount]);
  // The feed was read again (an unlock, a plan change, a block): stay on the same post, wherever it is now.
  const [seenPosts, setSeenPosts] = useState(posts);
  const [moves, setMoves] = useState(0);
  if (seenPosts !== posts) {
    setSeenPosts(posts);
    const ids = (list: typeof posts) => list.map((p) => p.id);
    const page = pageAfterChange(ids(seenPosts), ids(posts), current);
    if (seenCreated === createdCount && page !== current) {
      setCurrent(page);
      setMoves((n) => n + 1);
    }
  }
  // Page height = this view's height; the overlay's height keeps the state messages clear of it.
  const [pageHeight, setPageHeight] = useState(0);
  const [overlayHeight, setOverlayHeight] = useState(0);
  // Again on focus: a hidden tab cannot scroll on the web.
  useEffect(() => {
    if (focused) {
      pager.current?.scrollTo({ y: current * pageHeight, animated: false });
    }
    // The user's own scrolling changes `current` too, and must not be interrupted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves, focused]);
  const active = Math.min(current, Math.max(posts.length - 1, 0));

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!focused) return;
    const index = pageIndex(
      e.nativeEvent.contentOffset.y,
      pageHeight,
      posts.length,
    );
    setCurrent((prev) => (prev === index ? prev : index));
  };

  return (
    <View
      className="flex-1"
      style={{ marginBottom: navHeight }}
      onLayout={(e) => {
        // On the web a hidden tab measures 0; keeping the last height keeps the pager and its place.
        const { height } = e.nativeEvent.layout;
        if (height > 0) setPageHeight(height);
      }}
    >
      {pageHeight === 0 ? null : status === "ready" && posts.length > 0 ? (
        <ScrollView
          ref={pager}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onScroll}
        >
          {posts.map((post, i) => (
            // A plain View per page: react-native-web styles the direct children for scroll snapping.
            <View key={post.id} style={{ height: pageHeight }}>
              <MoodReel
                post={post}
                height={pageHeight}
                active={isPageActive(i, active, focused)}
                autoplay={!reduced}
                onOpenComments={setCommentsFor}
                onOpenOwnMenu={setMenuFor}
              />
            </View>
          ))}
        </ScrollView>
      ) : (
        <View
          className="flex-1 justify-center"
          style={{ paddingTop: overlayHeight }}
        >
          {status === "loading" ? (
            <LoadingState />
          ) : status === "error" ? (
            <ErrorState
              message="The feed could not be loaded."
              onRetry={reload}
            />
          ) : (
            <EmptyState
              emoji="expressionless"
              title="Nothing here yet"
              message="New posts from the creators will show up here."
            />
          )}
        </View>
      )}

      {/* Over the page, on a see-through band of the page colour so it reads on any photo. The block itself takes no touches
          or wheel (the page scrolls under it); only the counter does. box-none exists on phones only. */}
      <View
        className="absolute inset-x-0 top-0"
        style={{ pointerEvents: Platform.OS === "web" ? "none" : "box-none" }}
        onLayout={(e) => setOverlayHeight(e.nativeEvent.layout.height)}
      >
        <View
          {...decorativeA11y}
          className="pointer-events-none absolute inset-0 bg-background opacity-80"
        />
        <View
          {...decorativeA11y}
          className="pointer-events-none absolute inset-x-0 -bottom-3 h-3 bg-background opacity-40"
        />
        <View className="px-6 pb-3" style={{ paddingTop: sceneTop }}>
          <View className="mt-3 flex-row items-center justify-between">
            <View style={{ pointerEvents: "auto" }}>
              <BambooCounter />
            </View>
            <View className="flex-row items-center gap-3">
              <Text
                accessibilityRole="header"
                accessibilityLabel="BamBOOning"
                className="text-title font-extrabold text-ink"
              >
                Bam<Text className="text-primary">BOO</Text>ning
              </Text>
              {/* Earnings one tap from the reels, not only from Account. */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Creator earnings"
                hitSlop={6}
                onPress={() => router.push("/earnings")}
                className="h-11 w-11 items-center justify-center rounded-full border border-border bg-card active:opacity-80"
                style={{ pointerEvents: "auto" }}
              >
                <MaterialCommunityIcons
                  name="cash-multiple"
                  size={ui(22)}
                  color={colors.ink}
                />
              </Pressable>
            </View>
          </View>
        </View>
      </View>
      {menuFor ? (
        <OwnPostMenu postId={menuFor} onClose={() => setMenuFor(null)} />
      ) : null}
      {commentsFor ? (
        <MoodCommentsSheet
          postId={commentsFor}
          onClose={() => setCommentsFor(null)}
        />
      ) : null}
    </View>
  );
}
