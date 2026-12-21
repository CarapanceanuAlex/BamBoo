import type { ReactNode, Ref } from "react";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  type SharedValue,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN, scheduleOnUI } from "react-native-worklets";

import type { DeckItem } from "../deckAds";
import { interestLabels } from "../interests";
import { shadowStyle, useAppTheme } from "../theme";
import type { SwipeDirection } from "../types";
import { decorativeA11y } from "./Decor";
import { AdCard } from "./AdCard";
import { useLeafGust } from "./LeafGust";
import { PandaCard } from "./PandaCard";

export type SwipeCardHandle = { swipe: (direction: SwipeDirection) => void };

type SwipeCardProps = {
  // An ad card only dismisses: no stamps, no profile on tap.
  item: DeckItem;
  onSwiped: (direction: SwipeDirection) => void;
  // A tap on the card (not a drag) opens the profile.
  onOpenProfile: () => void;
  // Directions the card refuses to commit (plan limit): it springs back and onBlocked fires.
  lockedDirections: SwipeDirection[];
  onBlocked: (direction: SwipeDirection) => void;
  // Fires once when a swipe is accepted, before the card flies off (burst + haptics).
  onCommit: (direction: SwipeDirection) => void;
  // The top card writes its drag here; cards behind read it to step forward.
  dragX: SharedValue<number>;
  dragY: SharedValue<number>;
  // Position in the pack (0 = top). Only the top card is active: gestures and a11y live there.
  index: number;
  active: boolean;
  // Drag distance that counts as a full swipe, for the lift of cards behind.
  liftSpan: number;
  ref?: Ref<SwipeCardHandle>;
};

// Matches the shell's max width in the root layout.
export const maxWidth = 448;
export const commitRatio = 0.3;
// Pack look: each level down sits lower, smaller and a little fainter.
const levelOffset = 12;
const levelShrink = 0.05;
const levelMs = 220;
// Room the deck keeps below the pack for the two peeking levels.
export const packPeek = levelOffset * 2 + 4;
const commitVelocity = 800;

const stampBase = "rounded-[7px] border-4 bg-card px-3 py-1";
// Pause on the stamp when a button or action (not a drag) triggers the swipe.
const stampBeat = 170;

// Ink-seal stamp: grows in from 1.4x as `progress` nears 1, then punches once it lands.
function Stamp({
  progress,
  reduced,
  style,
  children,
}: {
  progress: SharedValue<number>;
  reduced: boolean;
  style: object;
  children: ReactNode;
}) {
  const landed = useSharedValue(1);
  useAnimatedReaction(
    () => progress.get() >= 1,
    (now, prev) => {
      if (now && !prev && !reduced)
        landed.set(
          withSequence(withTiming(1.18, { duration: 70 }), withSpring(1)),
        );
    },
  );
  const animated = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: interpolate(p, [0, 1], [0, 1], "clamp"),
      transform: reduced
        ? []
        : [{ scale: interpolate(p, [0, 1], [1.4, 1]) * landed.get() }],
    };
  });
  return (
    <Animated.View
      {...decorativeA11y}
      style={[{ pointerEvents: "none" }, style, animated]}
    >
      {children}
    </Animated.View>
  );
}

// 0..1 progress of the top card's drag; cards behind move up by this much.
function liftOf(x: number, y: number, span: number) {
  "worklet";
  return Math.min(1, Math.hypot(x, y) / span);
}

export function SwipeCard({
  item,
  onSwiped,
  onOpenProfile,
  lockedDirections,
  onBlocked,
  onCommit,
  dragX,
  dragY,
  index,
  active,
  liftSpan,
  ref,
}: SwipeCardProps) {
  const reduced = useReducedMotion();
  const leafGust = useLeafGust();
  const { colors } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const span = Math.min(width, maxWidth);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const flying = useSharedValue(false);
  // 0 -> 1 while the card is thrown; flyDir picks the extra tilt (1 like, -1 pass, 0 super-like).
  const flyP = useSharedValue(0);
  const flyDir = useSharedValue(0);
  // Direction whose stamp is shown in full for a button-triggered swipe.
  const forcedDir = useSharedValue<SwipeDirection | "">("");
  const forcedP = useSharedValue(0);
  const isActive = useSharedValue(active);
  // Layout effect: the new top must mirror its drag from the first frame.
  useLayoutEffect(() => {
    isActive.set(active);
  }, [isActive, active]);
  // The deck's copy follows the local drag of the top card only.
  useAnimatedReaction(
    () => ({ x: x.get(), y: y.get() }),
    (v) => {
      if (!isActive.get()) return;
      dragX.set(v.x);
      dragY.set(v.y);
    },
  );
  // Displayed depth in the pack; a new card starts one level deeper and fades in.
  const level = useSharedValue(index === 0 ? 0 : index + 1);
  const enter = useSharedValue(0);
  // A card that comes back on top (undo) drops in from slightly above.
  const rise = useRef(index === 0 ? 24 : 0).current;
  const mounted = useRef(false);
  // Layout effect: runs in the same commit as the deck's drag reset, before the next frame.
  useLayoutEffect(() => {
    const first = !mounted.current;
    mounted.current = true;
    if (reduced) {
      level.set(index);
      enter.set(withTiming(1, { duration: 200 }));
      return;
    }
    scheduleOnUI(() => {
      "worklet";
      // Re-base to the depth shown now (drag lift included), so the deck's reset can't jump it.
      if (!first)
        level.set(
          Math.max(0, level.get() - liftOf(dragX.get(), dragY.get(), liftSpan)),
        );
      level.set(withTiming(index, { duration: levelMs }));
      if (first) enter.set(withTiming(1, { duration: levelMs }));
    });
  }, [index, reduced, level, enter, dragX, dragY, liftSpan]);
  // Mirrors the prop for the gesture worklets.
  const locked = useSharedValue<SwipeDirection[]>(lockedDirections);
  useEffect(() => {
    locked.set(lockedDirections);
  }, [locked, lockedDirections]);

  // Declared before flyOff: a worklet captures what it uses when it is created.
  const fireCommit = (direction: SwipeDirection, delay: number) => {
    if (delay > 0) setTimeout(() => onCommit(direction), delay);
    else onCommit(direction);
  };

  const flyOff = (direction: SwipeDirection, staged = false) => {
    "worklet";
    if (flying.get()) return;
    if (locked.get().includes(direction)) {
      x.set(withSpring(0));
      y.set(withSpring(0));
      scheduleOnRN(onBlocked, direction);
      return;
    }
    flying.set(true);
    const up = direction === "superlike";
    const sign = direction === "like" ? 1 : -1;
    // A drag already showed the stamp; a button shows it for a beat first.
    const delay = staged ? stampBeat : 0;
    if (staged) {
      forcedDir.set(direction);
      // Timing, not spring: an overshoot would cross the "landed" threshold twice.
      forcedP.set(withTiming(1, { duration: stampBeat }));
    }
    // Burst and haptics start with the fly-off, after the stamp beat.
    scheduleOnRN(fireCommit, direction, delay);
    flyDir.set(up ? 0 : sign);
    // Commit on the JS thread; the card unmounts once the deck updates.
    const finish = (finished?: boolean) => {
      "worklet";
      if (finished) scheduleOnRN(onSwiped, direction);
    };
    if (reduced) {
      // Reduced motion: fade in place instead of sliding off.
      flyP.set(withDelay(delay, withTiming(1, { duration: 200 }, finish)));
      return;
    }
    flyP.set(withDelay(delay, withTiming(1, { duration: 250 })));
    (up ? y : x).set(
      withDelay(
        delay,
        withTiming(up ? -height : sign * span * 1.5, { duration: 250 }, finish),
      ),
    );
  };

  useImperativeHandle(ref, () => ({
    swipe: (direction) => flyOff(direction, true),
  }));

  const pan = Gesture.Pan()
    .enabled(active)
    .onUpdate((e) => {
      if (flying.get()) return;
      x.set(e.translationX);
      y.set(e.translationY);
    })
    .onEnd((e) => {
      if (flying.get()) return;
      scheduleOnRN(
        leafGust,
        e.translationX,
        e.translationY,
        e.velocityX,
        e.velocityY,
      );
      // The dominant axis decides, so a diagonal drag is never both a like and a super-like.
      const upward = -e.translationY > Math.abs(e.translationX);
      if (
        upward &&
        (-e.translationY > span * commitRatio || -e.velocityY > commitVelocity)
      ) {
        flyOff("superlike");
        return;
      }
      const far = Math.abs(e.translationX) > span * commitRatio;
      const fast = Math.abs(e.velocityX) > commitVelocity;
      if (far || fast) {
        const dir = far ? e.translationX : e.velocityX;
        flyOff(dir > 0 ? "like" : "pass");
      } else {
        x.set(withSpring(0));
        y.set(withSpring(0));
      }
    });

  const tap = Gesture.Tap()
    .enabled(active && item.kind === "panda")
    .onEnd((_e, success) => {
      if (success && !flying.get()) scheduleOnRN(onOpenProfile);
    });
  // Race: a drag fails the tap, a clean tap never starts the pan.
  const gesture = Gesture.Race(pan, tap);

  // Pack pose: depth d = level minus the top card's drag lift.
  const packStyle = useAnimatedStyle(() => {
    // Reduced motion: static depth pose, no drag lift or entrance movement.
    const lift = reduced ? 0 : liftOf(dragX.get(), dragY.get(), liftSpan);
    const d = Math.max(0, level.get() - lift);
    const e = enter.get();
    return {
      // Depth 3 is the hidden spare card: invisible, ready to fade in as it moves up.
      opacity: interpolate(d, [0, 1, 2, 3], [1, 1, 0.85, 0], "clamp") * e,
      transform: reduced
        ? [{ translateY: d * levelOffset }, { scale: 1 - d * levelShrink }]
        : [
            { translateY: d * levelOffset - (1 - e) * rise },
            { scale: (1 - d * levelShrink) * (0.95 + 0.05 * e) },
          ],
    };
  });
  const cardStyle = useAnimatedStyle(() => {
    const f = flyP.get();
    return {
      // Thrown cards fade a little; with reduced motion that is the only effect.
      opacity: reduced ? 1 - 0.5 * f : 1 - 0.25 * f,
      transform: [
        { translateX: x.get() },
        { translateY: y.get() },
        {
          rotate: `${x.get() / 20 + (reduced ? 0 : flyDir.get() * f * 10)}deg`,
        },
        { scale: reduced ? 1 : 1 - 0.08 * f },
      ],
    };
  });
  // Stamp progress 0..1: the drag toward its direction, or the forced beat of a button swipe.
  // Upward drag counts against LIKE/PASS so only one stamp shows at a time.
  const stampProgress = (direction: SwipeDirection, drag: number): number => {
    "worklet";
    const d = Math.max(0, drag) / (span * commitRatio);
    return Math.max(
      Math.min(d, 1),
      forcedDir.get() === direction ? forcedP.get() : 0,
    );
  };
  const likeP = useDerivedValue(() =>
    stampProgress("like", x.get() - Math.max(0, -y.get())),
  );
  const passP = useDerivedValue(() =>
    stampProgress("pass", -x.get() - Math.max(0, -y.get())),
  );
  const superP = useDerivedValue(() =>
    stampProgress("superlike", -y.get() - Math.abs(x.get())),
  );

  const panda = item.kind === "panda" ? item.panda : null;
  const label = !panda
    ? ""
    : `${panda.name}, ${panda.age}, ${panda.distanceKm === undefined ? "" : `${panda.distanceKm} km away `}in ${panda.location}. ${panda.trait ?? ""} ${panda.bio} Interests: ${interestLabels(panda.interests).join(", ")}.`;

  // An active ad is not one grouped element, so screen readers can reach its own button; the deck's buttons dismiss it.
  const a11y = !active
    ? decorativeA11y
    : !panda
      ? {}
      : {
          accessible: true,
          accessibilityLabel: label,
          accessibilityActions: [
            { name: "like", label: `Like ${panda.name}` },
            { name: "pass", label: `Pass on ${panda.name}` },
            { name: "superlike", label: `Super-like ${panda.name}` },
            { name: "profile", label: `View ${panda.name}'s profile` },
          ],
          // Only our own actions: a platform action like "activate" must not count as a pass.
          onAccessibilityAction: (e: {
            nativeEvent: { actionName: string };
          }) => {
            const action = e.nativeEvent.actionName;
            if (
              action === "like" ||
              action === "pass" ||
              action === "superlike"
            )
              flyOff(action, true);
            else if (action === "profile") onOpenProfile();
          },
        };

  return (
    // The pack layer owns depth; the inner card owns drag, so rotation pivots on the card's centre.
    <Animated.View
      style={[
        {
          position: "absolute",
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          // Only "auto"/"none": react-native-web passes inline pointerEvents to CSS as-is, and the browser
          // ignores "box-none"/"box-only", so a card that started as "none" never became touchable.
          pointerEvents: active ? "auto" : "none",
          // Anchored at the bottom so lower levels peek out under the top card.
          transformOrigin: "50% 100%",
        },
        packStyle,
      ]}
    >
      <GestureDetector gesture={gesture}>
        <Animated.View
          {...a11y}
          style={[
            {
              pointerEvents: active ? "auto" : "none",
              borderRadius: 7,
              // On the moving card, so the shadow follows the drag.
              boxShadow: shadowStyle(colors.shadow, {
                y: 3,
                blur: 10,
                opacity: 0.25,
              }),
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              userSelect: "none",
            },
            cardStyle,
          ]}
        >
          {/* The card takes the pointer, never the photo or text inside (what "box-only" did): on web a
              native image drag there cancelled the pointer and threw "Invalid pointer id". */}
          <View
            style={{
              // The ad's button must stay tappable.
              pointerEvents: panda ? "none" : "auto",
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          >
            {item.kind === "panda" ? (
              <PandaCard panda={item.panda} bioLines={3} />
            ) : (
              <AdCard ad={item.ad} />
            )}
          </View>
          {active && panda ? (
            <>
              <Stamp
                progress={likeP}
                reduced={reduced}
                style={{ position: "absolute", top: 32, left: 24 }}
              >
                <View className={`${stampBase} -rotate-12 border-primary`}>
                  <Text className="text-card-name font-extrabold text-primary">
                    LIKE
                  </Text>
                </View>
              </Stamp>
              <Stamp
                progress={passP}
                reduced={reduced}
                style={{ position: "absolute", top: 32, right: 24 }}
              >
                <View className={`${stampBase} rotate-12 border-danger`}>
                  <Text className="text-card-name font-extrabold text-danger">
                    PASS
                  </Text>
                </View>
              </Stamp>
              <Stamp
                progress={superP}
                reduced={reduced}
                style={{
                  position: "absolute",
                  top: 32,
                  left: 0,
                  right: 0,
                  alignItems: "center",
                }}
              >
                <View className={`${stampBase} border-accent`}>
                  <Text className="text-card-name font-extrabold text-accent">
                    SUPER
                  </Text>
                </View>
              </Stamp>
            </>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </Animated.View>
  );
}
