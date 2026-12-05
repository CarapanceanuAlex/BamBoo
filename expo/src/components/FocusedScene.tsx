import { useIsFocused } from "expo-router";
import { useLayoutEffect } from "react";
import Animated, { useAnimatedStyle } from "react-native-reanimated";

import { tabRoutes } from "../tabSwipe";
import { useSwipeFrom, useTabSwipe } from "./TabSwipe";

// For tabs: scenes are transparent so the backdrop shows through, and tabs really overlap
// (unfocused ones are only pushed behind via zIndex), so an unfocused tab is hidden at once and gets no
// touches or a11y (tab taps switch instantly). During a tab swipe (`TabSwipe`) it places the scene by the
// drag and keeps the swipe's start tab and its neighbours on screen.
export function FocusedScene({
  routeName,
  children,
}: {
  routeName: string;
  children: React.ReactNode;
}) {
  const focused = useIsFocused();
  const { pos, swiping, target, width, endSwipe } = useTabSwipe();
  const swipeFrom = useSwipeFrom();
  const index = tabRoutes.findIndex((name) => name === routeName);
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
  const hidden = !near && !focused;
  const slide = useAnimatedStyle(() => ({
    // An unfocused scene still shown right after a swipe must not cover the page.
    opacity: focused || swiping.get() ? 1 : 0,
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
