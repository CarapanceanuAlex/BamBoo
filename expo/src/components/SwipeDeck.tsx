import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { ReactNode, Ref } from "react";
import * as Haptics from "expo-haptics";
import { useImperativeHandle, useLayoutEffect, useRef } from "react";
import {
  Platform,
  Pressable,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "../theme";
import type { DeckItem } from "../deckAds";
import type { Panda, SwipeDirection } from "../types";
import { decorativeA11y } from "./Decor";
import { NoTabSwipe } from "./TabSwipe";
import { scheduleOnUI } from "react-native-worklets";

import {
  commitRatio,
  maxWidth,
  packPeek,
  SwipeCard,
  type SwipeCardHandle,
} from "./SwipeCard";

// Fire and forget: haptics are a nicety and never throw (none on web).
function haptic(direction: SwipeDirection | "blocked") {
  if (Platform.OS === "web") return;
  const run =
    direction === "like"
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
      : direction === "pass"
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
        : Haptics.notificationAsync(
            direction === "superlike"
              ? Haptics.NotificationFeedbackType.Success
              : Haptics.NotificationFeedbackType.Warning,
          );
  run.catch(() => {});
}

// Round action button: grows and brightens as the top card is dragged its way, bounces on tap.
function ActionButton({
  pull,
  reduced,
  children,
}: {
  // 0..1: how far the top card is dragged toward this button.
  pull: SharedValue<number>;
  reduced: boolean;
  children: (bounce: {
    onPressIn: () => void;
    onPressOut: () => void;
  }) => ReactNode;
}) {
  const tap = useSharedValue(1);
  const style = useAnimatedStyle(() => {
    const p = pull.get();
    return {
      transform: reduced ? [] : [{ scale: (1 + 0.15 * p) * tap.get() }],
    };
  });
  return (
    <Animated.View style={style}>
      {children({
        onPressIn: () => {
          if (!reduced) tap.set(withTiming(0.85, { duration: 80 }));
        },
        onPressOut: () => {
          if (!reduced) tap.set(withSpring(1));
        },
      })}
    </Animated.View>
  );
}

type SwipeDeckProps = {
  // Remaining cards (pandas and ads), top first; must not be empty.
  items: DeckItem[];
  onSwiped: (item: DeckItem, direction: SwipeDirection) => void;
  onOpenProfile: (panda: Panda) => void;
  onUndo: () => void;
  canUndo: boolean;
  // Directions over the plan's limit: the card snaps back and onBlocked fires.
  lockedDirections: SwipeDirection[];
  onBlocked: (direction: SwipeDirection) => void;
  // Fires when a swipe starts to fly off; the parent plays the burst so it outlives the deck.
  onBurst: (direction: SwipeDirection) => void;
  // Uses left today (null = unlimited), shown on the buttons.
  superLikesLeft: number | null;
  undosLeft: number | null;
  // Lets the screen swipe the top card, e.g. after a choice made on the profile page.
  ref?: Ref<SwipeCardHandle>;
};

// Small "uses left" count on a button; hidden when unlimited.
function CountBadge({ count }: { count: number | null }) {
  if (count === null) return null;
  return (
    <View
      {...decorativeA11y}
      className="absolute -right-1 -top-1 min-w-[18px] items-center rounded-full bg-ink px-1"
    >
      <Text className="text-meta font-bold text-card">{count}</Text>
    </View>
  );
}

export function SwipeDeck({
  items,
  onSwiped,
  onOpenProfile,
  onUndo,
  canUndo,
  lockedDirections,
  onBlocked,
  onBurst,
  superLikesLeft,
  undosLeft,
  ref,
}: SwipeDeckProps) {
  const { colors } = useAppTheme();
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const span = Math.min(width, maxWidth) * commitRatio;
  // The top card writes its drag here; buttons and the next card read it.
  const dragX = useSharedValue(0);
  const dragY = useSharedValue(0);
  // Same dominant-axis rule as the stamps, so a diagonal drag lifts only one button.
  const pull = (drag: number) => {
    "worklet";
    return Math.min(1, Math.max(0, drag / span));
  };
  const likePull = useDerivedValue(() =>
    pull(dragX.get() - Math.max(0, -dragY.get())),
  );
  const passPull = useDerivedValue(() =>
    pull(-dragX.get() - Math.max(0, -dragY.get())),
  );
  const superPull = useDerivedValue(() =>
    pull(-dragY.get() - Math.abs(dragX.get())),
  );
  const cardRef = useRef<SwipeCardHandle>(null);
  useImperativeHandle(ref, () => ({
    swipe: (direction) => cardRef.current?.swipe(direction),
  }));
  const [top] = items;
  const isAd = top.kind === "ad";
  // Ads only dismiss: no limits to hit, no names in the labels.
  const subject = top.kind === "panda" ? top.panda.name : "ad";
  // Top card plus 3 behind (the last is a hidden spare that fades out on undo); bottom-first, so the top renders last; each keeps one element for its whole life.
  const stack = items.slice(0, 4);
  const stackBottomFirst = [...stack].reverse();

  const handleSwiped = (direction: SwipeDirection) => {
    onSwiped(top, direction);
  };
  // Queued after the cards' re-base worklets (FIFO on web and native), so they read the old drag first.
  useLayoutEffect(() => {
    scheduleOnUI(() => {
      "worklet";
      dragX.set(0);
      dragY.set(0);
    });
  }, [top.key, dragX, dragY]);
  const handleBlocked = (direction: SwipeDirection) => {
    if (isAd) return;
    haptic("blocked");
    onBlocked(direction);
  };
  const handleCommit = (direction: SwipeDirection) => {
    if (isAd) return;
    haptic(direction);
    onBurst(direction);
  };

  return (
    <View className="flex-1 gap-4">
      <NoTabSwipe className="flex-1" style={{ marginBottom: packPeek }}>
        {stackBottomFirst.map((item) => {
          const index = stack.indexOf(item);
          return (
            <SwipeCard
              key={item.key}
              ref={index === 0 ? cardRef : undefined}
              item={item}
              index={index}
              active={index === 0}
              liftSpan={span}
              onSwiped={handleSwiped}
              lockedDirections={index === 0 && isAd ? [] : lockedDirections}
              onBlocked={handleBlocked}
              onCommit={handleCommit}
              dragX={dragX}
              dragY={dragY}
              onOpenProfile={() =>
                item.kind === "panda" && onOpenProfile(item.panda)
              }
            />
          );
        })}
      </NoTabSwipe>
      <View className="flex-row items-center justify-center gap-5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Undo last swipe${undosLeft === null ? "" : `, ${undosLeft} left today`}`}
          accessibilityState={{ disabled: !canUndo }}
          disabled={!canUndo}
          onPress={onUndo}
          className={`h-10 w-10 items-center justify-center rounded-full border-2 border-muted bg-card active:opacity-80 ${canUndo ? "" : "opacity-40"}`}
        >
          <MaterialCommunityIcons
            name="undo-variant"
            size={20}
            color={colors.muted}
          />
          <CountBadge count={undosLeft} />
        </Pressable>
        <ActionButton pull={passPull} reduced={reduced}>
          {(bounce) => (
            <Pressable
              {...bounce}
              accessibilityRole="button"
              accessibilityLabel={isAd ? "Dismiss ad" : `Pass on ${subject}`}
              onPress={() => cardRef.current?.swipe("pass")}
              className="h-14 w-14 items-center justify-center rounded-full border-2 border-danger bg-card active:opacity-80"
            >
              <MaterialCommunityIcons
                name="close"
                size={28}
                color={colors.danger}
              />
            </Pressable>
          )}
        </ActionButton>
        <ActionButton pull={superPull} reduced={reduced}>
          {(bounce) => (
            <Pressable
              {...bounce}
              accessibilityRole="button"
              accessibilityLabel={
                isAd
                  ? "Dismiss ad"
                  : `Super-like ${subject}${superLikesLeft === null ? "" : `, ${superLikesLeft} left today`}`
              }
              onPress={() => cardRef.current?.swipe("superlike")}
              className="h-12 w-12 items-center justify-center rounded-full border-2 border-accent bg-card active:opacity-80"
            >
              <MaterialCommunityIcons
                name="star"
                size={24}
                color={colors.accent}
              />
              <CountBadge count={superLikesLeft} />
            </Pressable>
          )}
        </ActionButton>
        <ActionButton pull={likePull} reduced={reduced}>
          {(bounce) => (
            <Pressable
              {...bounce}
              accessibilityRole="button"
              accessibilityLabel={isAd ? "Open ad" : `Like ${subject}`}
              onPress={() => cardRef.current?.swipe("like")}
              className="h-14 w-14 items-center justify-center rounded-full bg-primary active:opacity-80"
            >
              <MaterialCommunityIcons
                name="heart"
                size={28}
                color={colors.onPrimary}
              />
            </Pressable>
          )}
        </ActionButton>
      </View>
    </View>
  );
}
