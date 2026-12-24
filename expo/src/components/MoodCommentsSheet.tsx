import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Keyboard,
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  Easing,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { userMessage } from "../api";
import { buildThreads, threadRows, toggleLabel } from "../moodThreads";
import {
  expandedHeight,
  followDrag,
  growOnScroll,
  settleDrag,
} from "../sheetGrowth";
import { isLocalComment, useMood, usePostCreator } from "../state/mood";
import { useAppTheme } from "../theme";
import { CommentComposer, type CommentComposerHandle } from "./CommentComposer";
import { CommentRow } from "./CommentRow";
import { EmojiText } from "./EmojiText";
import { EmptyState } from "./EmptyState";
import { ErrorState } from "./ErrorState";
import { useLeafGust } from "./LeafGust";
import { LoadingState } from "./LoadingState";
import { PandaAvatar } from "./PandaAvatar";

// Share of the screen height the sheet covers.
const SHEET_RATIO = 0.62;
const SLIDE_MS = 260;

// The comments of a Mood post as a bottom sheet over the reel, which keeps playing above it: slides up (fades under reduced
// motion), grows to ~92% of the screen as the list is scrolled or the top is dragged up (math in `sheetGrowth.ts`), and closes
// by the dimmed area, the X, Android back, Escape on the web, or a downward drag on its top (first back to the base height).
// Mount it to open; it calls `onClose` once it has slid away.
export function MoodCommentsSheet({
  postId,
  onClose,
}: {
  postId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const { colors, ui, cssVars } = useAppTheme();
  const reduced = useReducedMotion();
  const leafGust = useLeafGust();
  const { height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sheetHeight = Math.round(screenHeight * SHEET_RATIO);
  // How far the sheet can grow past its base height.
  const maxExtra =
    expandedHeight(screenHeight, insets.top, sheetHeight) - sheetHeight;
  const { status, getPost, commentsFor, loadComments, likeComment } = useMood();
  const post = getPost(postId);
  const comments = commentsFor(postId);
  const creator = usePostCreator(post);
  const composer = useRef<CommentComposerHandle>(null);

  // The message of a failed load (e.g. the 403 for a locked post); empty = fine.
  const [loadError, setLoadError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  // Top-level comments whose replies are open.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  useEffect(() => {
    let cancelled = false;
    loadComments(postId).catch(
      (e) =>
        !cancelled &&
        setLoadError(userMessage(e, "Comments could not be loaded.")),
    );
    return () => {
      cancelled = true;
    };
  }, [postId, loadComments, retryKey]);

  // 0 = hidden, 1 = open; `drag` is the finger's downward pull on top of that.
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  // Growth in px past the base height (0 to maxExtra), and its value when the current drag began.
  const extra = useSharedValue(0);
  const dragStart = useSharedValue(0);
  const closing = useSharedValue(false);
  useEffect(() => {
    progress.set(
      withTiming(1, {
        duration: reduced ? 150 : SLIDE_MS,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [progress, reduced]);

  const close = () => {
    if (closing.get()) return;
    closing.set(true);
    progress.set(
      withTiming(0, { duration: reduced ? 150 : 200 }, (finished) => {
        if (finished) scheduleOnRN(onClose);
      }),
    );
  };

  // Going to another screen: the sheet is gone at once (no slide), so that screen is not covered.
  const leave = () => onClose();

  // The list offset growth is counted from, and its latest offset.
  const anchor = useSharedValue(0);
  const offsetY = useSharedValue(0);
  // The keyboard caps the sheet's height (maxHeight 100%), so scrolling must not feed growth then.
  const keyboardOpen = useSharedValue(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(
      ios ? "keyboardWillShow" : "keyboardDidShow",
      () => keyboardOpen.set(true),
    );
    const hide = Keyboard.addListener(
      ios ? "keyboardWillHide" : "keyboardDidHide",
      () => keyboardOpen.set(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, [keyboardOpen]);

  const pan = Gesture.Pan()
    .onBegin(() => {
      dragStart.set(extra.get());
    })
    .onUpdate((e) => {
      if (closing.get()) return;
      const next = followDrag(dragStart.get(), e.translationY, maxExtra);
      extra.set(next.extra);
      drag.set(next.pull);
    })
    .onEnd((e) => {
      if (closing.get()) return;
      scheduleOnRN(
        leafGust,
        e.translationX,
        e.translationY,
        e.velocityX,
        e.velocityY,
      );
      const end = settleDrag({
        startExtra: dragStart.get(),
        translationY: e.translationY,
        velocityY: e.velocityY,
        base: sheetHeight,
        max: maxExtra,
      });
      if (end.kind === "close") {
        scheduleOnRN(close);
      } else {
        // Under reduced motion both jump.
        extra.set(
          reduced ? end.extra : withTiming(end.extra, { duration: 180 }),
        );
        drag.set(reduced ? 0 : withSpring(0));
        // The list may have been scrolled meanwhile: growth counts from where it is now.
        anchor.set(offsetY.get());
      }
    });

  // The list's scroll goes to the sheet first: it grows until expanded, and the list only moves for what is left over.
  const list = useAnimatedRef<Animated.FlatList<unknown>>();
  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: (e) => {
      anchor.set(e.contentOffset.y);
    },
    onScroll: (e) => {
      const y = e.contentOffset.y;
      offsetY.set(y);
      // Not growing (expanded, keyboard up, or scrolling up): follow the list, so the next growth counts from here.
      // Never below 0: an iOS bounce must not count as growth on the way back. (A web wheel sends no begin-drag.)
      if (y < anchor.get() || extra.get() >= maxExtra || keyboardOpen.get()) {
        anchor.set(Math.max(y, 0));
        return;
      }
      const grown = growOnScroll(extra.get(), y - anchor.get(), maxExtra);
      if (grown.extra === extra.get()) return;
      extra.set(grown.extra);
      scrollTo(list, 0, anchor.get() + grown.leftover, false);
    },
  });

  const sheetStyle = useAnimatedStyle(() => ({
    height: sheetHeight + extra.get(),
    opacity: reduced ? progress.get() : 1,
    transform: [
      {
        translateY: reduced
          ? drag.get()
          : (1 - progress.get()) * (sheetHeight + extra.get()) + drag.get(),
      },
    ],
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.get() * 0.5 }));

  const toggleReplies = (parentId: string) =>
    setExpanded((open) => {
      const next = new Set(open);
      if (!next.delete(parentId)) next.add(parentId);
      return next;
    });
  const openProfile = (pandaId: string) => {
    leave();
    router.push({ pathname: "/profile", params: { id: pandaId } });
  };
  const rows = threadRows(buildThreads(comments ?? []), expanded);

  const header = (
    <GestureDetector gesture={pan}>
      <View>
        <View className="items-center pt-2">
          <View
            accessibilityElementsHidden
            className="h-1 w-10 rounded-full bg-border-strong"
          />
        </View>
        <View className="h-12 flex-row items-center gap-1 px-[18px]">
          <Text
            accessibilityRole="header"
            className="flex-1 text-heading font-extrabold text-ink"
          >
            Comments
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close comments"
            hitSlop={8}
            onPress={close}
            className="-mr-2 h-11 w-11 items-center justify-center active:opacity-80"
          >
            <MaterialCommunityIcons
              name="close"
              size={ui(26)}
              color={colors.primary}
            />
          </Pressable>
        </View>
      </View>
    </GestureDetector>
  );

  let content: React.ReactNode;
  if (!post || !creator) {
    content = (
      <View className="flex-1">
        {status === "loading" ? (
          <LoadingState />
        ) : status === "error" ? (
          <ErrorState message="This post could not be loaded." />
        ) : (
          <EmptyState
            emoji="confused"
            title="Post not found"
            message="It may have been removed."
            action={{ label: "Close", onPress: close }}
          />
        )}
      </View>
    );
  } else {
    content = (
      <View className="flex-1">
        <Animated.FlatList
          ref={list}
          onScroll={onScroll}
          scrollEventThrottle={16}
          // Reanimated's FlatList drops className, so layout goes in style.
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: ui(18),
            paddingBottom: ui(16),
          }}
          keyboardShouldPersistTaps="handled"
          data={rows}
          keyExtractor={(row) =>
            row.kind === "toggle" ? `replies-${row.parentId}` : row.comment.id
          }
          renderItem={({ item: row }) =>
            row.kind === "toggle" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: row.open }}
                onPress={() => toggleReplies(row.parentId)}
                className="ml-12 min-h-11 justify-center active:opacity-80"
              >
                <Text className="text-caption font-bold text-muted">
                  {toggleLabel(row.count, row.open)}
                </Text>
              </Pressable>
            ) : (
              <CommentRow
                comment={row.comment}
                isReply={row.reply}
                onLike={() => likeComment(postId, row.comment.id)}
                // No Reply on a comment still being sent, or when commenting is closed (locked post).
                onReply={
                  post.locked || isLocalComment(row.comment)
                    ? undefined
                    : () => composer.current?.startReply(row.comment)
                }
                onOpenProfile={openProfile}
              />
            )
          }
          ListHeaderComponent={
            // The caption comes first, like on Instagram.
            <View className="mb-1 flex-row items-start gap-3 border-b border-border py-3">
              <PandaAvatar panda={creator} size={36} />
              <View className="flex-1">
                <Text className="text-body font-extrabold text-ink">
                  {creator.name}
                </Text>
                <EmojiText
                  text={post.caption}
                  fontSize={16}
                  className="text-body leading-body text-ink"
                />
              </View>
            </View>
          }
          ListEmptyComponent={
            loadError ? (
              <ErrorState
                message={loadError}
                onRetry={() => {
                  setLoadError("");
                  setRetryKey((n) => n + 1);
                }}
              />
            ) : comments === null ? (
              <LoadingState className="items-center p-6" />
            ) : (
              <EmptyState
                emoji="slight_smile"
                title="No comments yet"
                message="Be the first to say something."
                className="p-6"
              />
            )
          }
        />

        {post.locked ? (
          <Text className="px-[18px] pb-4 pt-2 text-center text-caption text-muted">
            Unlock this post to comment.
          </Text>
        ) : (
          <CommentComposer
            ref={composer}
            postId={postId}
            sheetHeight={sheetHeight}
            onLeave={leave}
            // Your own reply opens its thread so you see it.
            onReplySent={(parentId) =>
              setExpanded((open) => new Set(open).add(parentId))
            }
          />
        )}
      </View>
    );
  }

  return (
    <Modal
      transparent
      animationType="none"
      // Back (or Escape) closes an open tray first.
      onRequestClose={() => {
        if (!composer.current?.closeTray()) close();
      }}
    >
      <GestureHandlerRootView style={{ flex: 1 }}>
        {/* On web the Modal is portalled outside ThemeProvider, so re-apply the colour variables (like AppModal). */}
        <View className="flex-1" style={cssVars}>
          <KeyboardAvoidingView
            className="flex-1 justify-end"
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close comments"
              onPress={close}
              className="absolute inset-0"
            >
              <Animated.View
                style={[
                  { flex: 1, backgroundColor: colors.shadowDeep },
                  dimStyle,
                ]}
              />
            </Pressable>
            <Animated.View
              accessibilityViewIsModal
              style={[
                {
                  // With the keyboard up the container shrinks: the sheet shrinks with it (its list gives way), so its top stays on screen.
                  maxHeight: "100%",
                  width: "100%",
                  maxWidth: 448,
                  alignSelf: "center",
                },
                sheetStyle,
              ]}
            >
              <View className="flex-1 overflow-hidden rounded-t-[16px] border-2 border-b-0 border-primary bg-background">
                {header}
                {content}
              </View>
            </Animated.View>
          </KeyboardAvoidingView>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
