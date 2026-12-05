import { useIsFocused, useRouter } from "expo-router";
import {
  createContext,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated as RNAnimated,
  View,
  type ViewProps,
  useWindowDimensions,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import {
  Easing,
  type SharedValue,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  dragPosition,
  pointInRects,
  releaseTarget,
  swipeActivatePx,
  swipeFailPx,
  tabRoutes,
  tabTransitionMs,
} from "../tabSwipe";
import { useBottomNavHeight } from "./BottomNav";

// 1 while a tab swipe (drag, landing) is under way: the tab animation in `app/(tabs)/_layout.tsx`
// then keeps every scene opaque and in place, because the swipe moves the scenes itself.
export const tabSwipeMode = new RNAnimated.Value(0);

const tabHrefs = {
  discover: "/discover",
  matches: "/matches",
  mood: "/mood",
  shop: "/shop",
  account: "/account",
} as const;

type TabSwipeValue = {
  // Page position in tab units (1 = Matches); scene i sits at (i - pos) * width while `swiping`.
  pos: SharedValue<number>;
  swiping: SharedValue<boolean>;
  // Tab a swipe navigated to, so its focus change is not mistaken for a tap on the nav.
  target: SharedValue<number>;
  width: SharedValue<number>;
  endSwipe: () => void;
  registerBlocker: (ref: RefObject<View | null>) => () => void;
};

const TabSwipeContext = createContext<TabSwipeValue | null>(null);
// Tab the current swipe started from; its neighbours must be shown.
const SwipeFromContext = createContext<number | null>(null);

export function useTabSwipe() {
  const value = useContext(TabSwipeContext);
  if (!value) throw new Error("useTabSwipe needs <TabSwipe>");
  return value;
}

export function useSwipeFrom() {
  return useContext(SwipeFromContext);
}

// A swipe that starts inside this view never moves the tab: for the Discover card and sideways
// scrollers, which keep their own drag. The view's rect is measured on touch down.
export function NoTabSwipe(props: ViewProps) {
  const swipe = useContext(TabSwipeContext);
  const focused = useIsFocused();
  const ref = useRef<View>(null);
  const register = swipe?.registerBlocker;
  useEffect(() => {
    if (!focused || !register) return;
    return register(ref);
  }, [focused, register]);
  return <View ref={ref} collapsable={false} {...props} />;
}

// Sideways swipe on the tab pages (not the bottom nav) that follows the finger: the current scene
// moves with it and the neighbour tab slides in beside it. Scenes position themselves in `FocusedScene`.
export function TabSwipe({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const screen = useWindowDimensions();
  const navHeight = useBottomNavHeight();
  const count = tabRoutes.length;

  const pos = useSharedValue(0);
  const swiping = useSharedValue(false);
  const target = useSharedValue(-1);
  const width = useSharedValue(Math.min(screen.width, 448));
  // Gesture bookkeeping, UI thread only.
  const downX = useSharedValue(0);
  const downY = useSharedValue(0);
  const originX = useSharedValue(0);
  const startIndex = useSharedValue(0);
  const dragging = useSharedValue(false);
  const rejected = useSharedValue(false);
  const inArea = useSharedValue(true);
  const measured = useSharedValue(true);
  const measureToken = useSharedValue(0);
  const blocks = useSharedValue<number[]>([]);

  const [from, setFrom] = useState<number | null>(null);
  // Plain mutable state of the JS side (a ref would make the compiler lint object to the worklets below).
  const [js] = useState(() => ({
    blockers: new Set<RefObject<View | null>>(),
    endTimers: new Set<ReturnType<typeof setTimeout>>(),
  }));

  const clearEndTimer = useCallback(() => {
    js.endTimers.forEach(clearTimeout);
    js.endTimers.clear();
  }, [js]);

  const endSwipe = useCallback(() => {
    clearEndTimer();
    tabSwipeMode.setValue(0);
    setFrom(null);
    swiping.set(false);
    target.set(-1);
  }, [clearEndTimer, swiping, target]);

  const beginSwipe = useCallback(
    (index: number) => {
      clearEndTimer();
      tabSwipeMode.setValue(1);
      setFrom(index);
    },
    [clearEndTimer],
  );

  // After landing, keep the old scene in place until the tab animation is over.
  const scheduleEnd = useCallback(() => {
    clearEndTimer();
    js.endTimers.add(setTimeout(endSwipe, tabTransitionMs + 120));
  }, [js, clearEndTimer, endSwipe]);

  const goTo = useCallback(
    (index: number) => router.navigate(tabHrefs[tabRoutes[index]]),
    [router],
  );

  const registerBlocker = useCallback(
    (ref: RefObject<View | null>) => {
      js.blockers.add(ref);
      return () => {
        js.blockers.delete(ref);
      };
    },
    [js],
  );

  useEffect(() => clearEndTimer, [clearEndTimer]);

  const measureBlockers = useCallback(() => {
    const token = measureToken.get() + 1;
    measureToken.set(token);
    const refs = [...js.blockers];
    const out: number[] = [];
    let left = refs.length;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (timer) clearTimeout(timer);
      if (token !== measureToken.get()) return;
      measureToken.set(token + 1);
      blocks.set(out);
      measured.set(true);
    };
    if (!left) return done();
    for (const ref of refs) {
      const view = ref.current;
      if (!view) {
        if (--left === 0) done();
        continue;
      }
      view.measureInWindow((x, y, w, h) => {
        out.push(x, y, w, h);
        if (--left === 0) done();
      });
    }
    // Never leave the swipe waiting on a measure that did not answer; an unknown blocker (the Discover card,
    // a scroller) might be under the finger, so this touch is not a tab swipe.
    timer = setTimeout(() => {
      timer = undefined;
      if (left > 0) rejected.set(true);
      done();
    }, 120);
  }, [js, measureToken, blocks, measured, rejected]);

  const release = (velocityX: number) => {
    "worklet";
    const start = startIndex.get();
    const w = width.get();
    const to = releaseTarget(
      start,
      (start - pos.get()) * w,
      velocityX,
      w,
      count,
    );
    dragging.set(false);
    if (to !== start) {
      target.set(to);
      scheduleOnRN(goTo, to);
    }
    // Navigating at once updates the nav; the slide below is the only motion (see `tabSwipeMode`).
    pos.set(
      withTiming(
        to,
        { duration: reduced ? 80 : 200, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) scheduleOnRN(scheduleEnd);
        },
      ),
    );
  };

  // Manual activation: we decide from the touch itself, so a drag that starts on the Discover card
  // or a sideways scroller (see `NoTabSwipe`) is never claimed and the tap and scroll stay untouched.
  const pan = Gesture.Pan()
    .manualActivation(true)
    .onTouchesDown((e) => {
      const t = e.allTouches[0];
      if (!t) return;
      downX.set(t.absoluteX);
      downY.set(t.absoluteY);
      rejected.set(false);
      inArea.set(t.absoluteY < screen.height - navHeight);
      measured.set(false);
      scheduleOnRN(measureBlockers);
    })
    .onTouchesMove((e, manager) => {
      const t = e.allTouches[0];
      if (!t || rejected.get()) return;
      if (!dragging.get()) {
        const dx = t.absoluteX - downX.get();
        const dy = t.absoluteY - downY.get();
        if (
          !inArea.get() ||
          e.numberOfTouches > 1 ||
          Math.abs(dy) > swipeFailPx ||
          (measured.get() &&
            pointInRects(blocks.get(), downX.get(), downY.get()))
        ) {
          rejected.set(true);
          manager.fail();
          return;
        }
        if (Math.abs(dx) < swipeActivatePx || !measured.get()) return;
        dragging.set(true);
        originX.set(t.absoluteX);
        startIndex.set(Math.round(pos.get()));
        swiping.set(true);
        scheduleOnRN(beginSwipe, startIndex.get());
        manager.activate();
      }
      pos.set(
        dragPosition(
          startIndex.get(),
          t.absoluteX - originX.get(),
          width.get(),
          count,
        ),
      );
    })
    .onEnd((e) => {
      if (dragging.get()) release(e.velocityX);
    })
    .onFinalize(() => {
      // Cancelled by the system: settle back.
      if (dragging.get()) release(0);
    });

  const value = useMemo<TabSwipeValue>(
    () => ({ pos, swiping, target, width, endSwipe, registerBlocker }),
    [pos, swiping, target, width, endSwipe, registerBlocker],
  );

  return (
    <TabSwipeContext.Provider value={value}>
      <SwipeFromContext.Provider value={from}>
        <GestureDetector
          gesture={pan}
          // Web: let the browser keep vertical scrolling and text selection.
          touchAction="pan-y"
          userSelect="auto"
          enableContextMenu
        >
          <View
            className="flex-1 overflow-hidden"
            onLayout={(e) => width.set(e.nativeEvent.layout.width)}
          >
            {children}
          </View>
        </GestureDetector>
      </SwipeFromContext.Provider>
    </TabSwipeContext.Provider>
  );
}
