import { useIsFocused } from "expo-router";
import { useEffect, useLayoutEffect, useState } from "react";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
} from "react-native-reanimated";

import { tabRoutes, tabTransitionMs } from "../tabSwipe";
import { useSwipeFrom, useTabSwipe } from "./TabSwipe";

export { tabTransitionMs };

// For tabs: scenes are transparent so the backdrop shows through, and tabs really overlap
// (unfocused ones are only pushed behind via zIndex). The tab animation fades unfocused scenes to
// opacity 0; this wrapper also blocks their touches and a11y at once, and only drops them
// (`display: none`) after the outgoing animation, so the old tab can still slide away.
// During a tab swipe (`TabSwipe`) it also places the scene by the drag and keeps the two scenes
// next to the swipe's start tab on screen.
export function FocusedScene({
  routeName,
  children,
}: {
  routeName: string;
  children: React.ReactNode;
}) {
  const focused = useIsFocused();
  // Reduced motion has no tab animation (no fade to 0), so a blurred tab must hide at once or it shows through.
  const reduced = useReducedMotion();
  const { pos, swiping, target, width, endSwipe } = useTabSwipe();
  const swipeFrom = useSwipeFrom();
  const index = tabRoutes.findIndex((name) => name === routeName);
  const [gone, setGone] = useState(!focused);
  // Adjust state while rendering (not in an effect) so a refocused tab shows in the same pass.
  if (focused && gone) setGone(false);
  useEffect(() => {
    if (focused || reduced) return;
    const timer = setTimeout(() => setGone(true), tabTransitionMs + 80);
    return () => clearTimeout(timer);
  }, [focused, reduced]);
  // A focus change the swipe did not cause (nav tap, deep link): the page jumps there.
  useLayoutEffect(() => {
    if (!focused || target.get() === index) return;
    if (pos.get() !== index || swiping.get()) {
      pos.set(index);
      endSwipe();
    }
  }, [focused, index, pos, swiping, target, endSwipe]);
  // The start tab and its neighbours stay shown for the whole swipe, landing slide included.
  const near = swipeFrom !== null && Math.abs(index - swipeFrom) <= 1;
  const hidden = !near && (gone || (!focused && reduced));
  const slide = useAnimatedStyle(() => ({
    // Reduced motion has no fading interpolator: an unfocused scene left shown after a swipe must not cover the page.
    opacity: !reduced || focused || swiping.get() ? 1 : 0,
    transform: [
      {
        translateX: swiping.get() ? (index - pos.get()) * width.get() : 0,
      },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          display: hidden ? "none" : "flex",
          pointerEvents: focused ? "auto" : "none",
        },
        slide,
      ]}
      aria-hidden={!focused}
      importantForAccessibility={focused ? "auto" : "no-hide-descendants"}
    >
      {children}
    </Animated.View>
  );
}
