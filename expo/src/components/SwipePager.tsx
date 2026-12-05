import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useLeafGust } from "./LeafGust";

// Swipeable pages (onboarding, the perks after an upgrade). Our own pan, so it follows a finger or a mouse on
// the web (a horizontal ScrollView can't be mouse-dragged): a quarter of the width or a flick turns the page,
// the ends give a little (rubber band). `index` is controlled: a Next button just sets it.
export function SwipePager({
  pages,
  index,
  onIndexChange,
  style,
}: {
  pages: ReactNode[];
  index: number;
  onIndexChange: (index: number) => void;
  // `{ flex: 1 }` to fill a screen; leave it out to be as tall as the tallest page (inside a ScrollView).
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const leafGust = useLeafGust();
  const [width, setWidth] = useState(0);
  // Row offset in px, and the page shown as the UI thread knows it (before React re-renders).
  const offset = useSharedValue(0);
  const current = useSharedValue(index);
  const count = pages.length;

  // The parent's Next slides to the page; a swipe already settled itself (`current` matches), so it is left
  // alone; a new width (first layout, resize) snaps into place without sliding.
  const laidOut = useRef(0);
  useEffect(() => {
    const resized = laidOut.current !== width;
    laidOut.current = width;
    if (!resized && current.get() === index) return;
    current.set(index);
    offset.set(
      withTiming(-index * width, {
        duration: reduced || resized ? 0 : 260,
        easing: Easing.out(Easing.cubic),
      }),
    );
  }, [index, width, reduced, current, offset]);

  const onLayout = (event: LayoutChangeEvent) =>
    setWidth(event.nativeEvent.layout.width);

  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-20, 20])
    .onUpdate((e) => {
      const at = current.get();
      const pull =
        (at === 0 && e.translationX > 0) ||
        (at === count - 1 && e.translationX < 0)
          ? e.translationX / 3
          : e.translationX;
      offset.set(-at * width + pull);
    })
    .onEnd((e) => {
      scheduleOnRN(
        leafGust,
        e.translationX,
        e.translationY,
        e.velocityX,
        e.velocityY,
      );
      const forward = e.translationX < -width / 4 || e.velocityX < -500;
      const back = e.translationX > width / 4 || e.velocityX > 500;
      const at = current.get();
      const to =
        forward && at < count - 1 ? at + 1 : back && at > 0 ? at - 1 : at;
      current.set(to);
      offset.set(
        withTiming(-to * width, {
          duration: reduced ? 0 : 260,
          easing: Easing.out(Easing.cubic),
        }),
      );
      if (to !== at) scheduleOnRN(onIndexChange, to);
    });

  const rowStyle = useAnimatedStyle(() => ({
    flexDirection: "row",
    transform: [{ translateX: offset.get() }],
  }));

  return (
    <GestureDetector gesture={swipe}>
      <View
        onLayout={onLayout}
        // A mouse drag on the web turns the page instead of selecting text.
        style={[{ overflow: "hidden", userSelect: "none" }, style]}
      >
        {/* Grows to fill a sized pager; in an unsized one it takes the tallest page's height. */}
        <Animated.View style={[{ flexGrow: 1 }, rowStyle]}>
          {pages.map((page, i) => (
            <View
              key={i}
              // Only the page on screen is read out; the others sit off to the side.
              aria-hidden={i !== index}
              importantForAccessibility={
                i === index ? "auto" : "no-hide-descendants"
              }
              style={{ width }}
            >
              {page}
            </View>
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

// Page dots under a SwipePager: the current one is a wider bar.
export function PagerDots({ count, index }: { count: number; index: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`Page ${index + 1} of ${count}`}
      className="flex-row items-center justify-center gap-2"
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          className={`h-2 rounded-full ${i === index ? "w-6 bg-primary" : "w-2 bg-border"}`}
        />
      ))}
    </View>
  );
}
