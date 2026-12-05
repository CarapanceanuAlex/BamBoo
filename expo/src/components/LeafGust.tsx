import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Image,
  Platform,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import {
  gustLeaves,
  gustMaxMs,
  readFling,
  readGust,
  type GustDirection,
  type LeafSpec,
  type TouchSample,
} from "../leafGust";
import { useAppTheme } from "../theme";
import { decorativeA11y } from "./Decor";

const leaf = require("../../../assets/leaf.png");

// A new gust waits this long after the last one, so fast scrolling doesn't bury the screen.
const cooldownMs = 450;
const maxGusts = 3;

// Gesture Handler drags (cards, tab swipe, onboarding) cancel the raw touches on phones, so those gestures
// report their own end here: `useLeafGust()(dx, dy, vx, vy)` from `onEnd` (via scheduleOnRN).
type Fling = (dx: number, dy: number, vx: number, vy: number) => void;
const LeafGustContext = createContext<Fling>(() => {});

// Web only: drags that start inside an element with this attribute (a slider) never blow leaves. Phones need
// nothing: a Gesture Handler drag cancels the raw touches the gust reads there.
const noLeafGustAttr = "data-no-leaf-gust";
export const noLeafGust = (el: unknown) => {
  if (el instanceof Element) el.setAttribute(noLeafGustAttr, "");
};

export function useLeafGust() {
  return useContext(LeafGustContext);
}

type Gust = { id: number; direction: GustDirection; leaves: LeafSpec[] };

// Keeps the first sample (total travel) and the latest ones (end speed), so a long hold stays small.
function addSample(samples: TouchSample[], sample: TouchSample) {
  samples.push(sample);
  if (samples.length > 40) samples.splice(1, samples.length - 30);
}

function Leaf({ spec, horizontal }: { spec: LeafSpec; horizontal: boolean }) {
  const p = useSharedValue(0);
  const { delay, duration } = spec;
  useEffect(() => {
    p.set(
      withDelay(
        delay,
        withTiming(1, { duration, easing: Easing.out(Easing.quad) }),
      ),
    );
    return () => cancelAnimation(p);
  }, [p, delay, duration]);
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const wave = spec.sway * Math.sin(t * Math.PI * spec.waves);
    return {
      // Hidden while it waits for its delay, then fades in and out at the ends.
      opacity: t < 0.08 ? t / 0.08 : t > 0.6 ? (1 - t) / 0.4 : 1,
      transform: [
        {
          translateX:
            spec.fromX + (spec.toX - spec.fromX) * t + (horizontal ? 0 : wave),
        },
        {
          translateY:
            spec.fromY + (spec.toY - spec.fromY) * t + (horizontal ? wave : 0),
        },
        { rotate: `${spec.startAngle + spec.spin * t}deg` },
      ],
    };
  });
  return (
    <Animated.View
      {...decorativeA11y}
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: spec.size,
          height: spec.size,
          // Each leaf too: on the web an image can take pointer events back from a "none" parent.
          pointerEvents: "none",
        },
        style,
      ]}
    >
      <Image
        source={leaf}
        resizeMode="contain"
        style={{ width: spec.size, height: spec.size }}
      />
    </Animated.View>
  );
}

// Wraps the app: a fast swipe anywhere (up, down, left or right) blows a burst of bamboo leaves across the
// screen the way the finger moved. It only watches touches (never claims them) and is off under reduced motion.
export function LeafGust({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const { ui } = useAppTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [gusts, setGusts] = useState<Gust[]>([]);
  const state = useRef({
    samples: [] as TouchSample[],
    lastGust: 0,
    nextId: 0,
    timers: new Set<ReturnType<typeof setTimeout>>(),
  });

  const blow = (direction: GustDirection | null) => {
    const s = state.current;
    if (reduced || !size.width) return;
    const now = Date.now();
    if (!direction || now - s.lastGust < cooldownMs) return;
    s.lastGust = now;
    const id = s.nextId++;
    const leaves = gustLeaves(direction, size.width, size.height).map((l) => ({
      ...l,
      size: ui(l.size),
    }));
    setGusts((prev) => [...prev, { id, direction, leaves }].slice(-maxGusts));
    const timer = setTimeout(() => {
      s.timers.delete(timer);
      setGusts((prev) => prev.filter((g) => g.id !== id));
    }, gustMaxMs + 100);
    s.timers.add(timer);
  };
  // The listeners below always call the latest `blow` (size, reduced motion, UI size).
  const blowRef = useRef(blow);
  useEffect(() => {
    blowRef.current = blow;
  });

  useEffect(() => {
    const timers = state.current.timers;
    return () => timers.forEach(clearTimeout);
  }, []);

  // Web: window pointer events see every drag, mouse included, whoever handles it (except inside `noLeafGust`).
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const s = state.current;
    let down = false;
    const sample = (e: PointerEvent) => ({
      x: e.clientX,
      y: e.clientY,
      t: e.timeStamp,
    });
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary) return;
      if (
        e.target instanceof Element &&
        e.target.closest(`[${noLeafGustAttr}]`)
      ) {
        return;
      }
      down = true;
      s.samples = [sample(e)];
    };
    const onMove = (e: PointerEvent) => {
      if (down && e.isPrimary) addSample(s.samples, sample(e));
    };
    const onUp = (e: PointerEvent) => {
      if (!down || !e.isPrimary) return;
      down = false;
      addSample(s.samples, sample(e));
      blowRef.current(readGust(s.samples));
      s.samples = [];
    };
    const onCancel = () => {
      down = false;
      s.samples = [];
    };
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("pointerdown", onDown, opts);
    window.addEventListener("pointermove", onMove, opts);
    window.addEventListener("pointerup", onUp, opts);
    window.addEventListener("pointercancel", onCancel, opts);
    // A mouse released outside the window sends no pointerup here: forget that drag.
    window.addEventListener("blur", onCancel);
    return () => {
      window.removeEventListener("pointerdown", onDown, opts);
      window.removeEventListener("pointermove", onMove, opts);
      window.removeEventListener("pointerup", onUp, opts);
      window.removeEventListener("pointercancel", onCancel, opts);
      window.removeEventListener("blur", onCancel);
    };
  }, []);

  // Phones: raw touch events bubble to this view whoever answers them; they never take the touch.
  const sample = (e: GestureResponderEvent): TouchSample => ({
    x: e.nativeEvent.pageX,
    y: e.nativeEvent.pageY,
    // Event time when the platform gives one, else now (both in ms).
    t: e.nativeEvent.timestamp || Date.now(),
  });
  const touch =
    Platform.OS === "web"
      ? {}
      : {
          onTouchStart: (e: GestureResponderEvent) => {
            state.current.samples =
              e.nativeEvent.touches.length > 1 ? [] : [sample(e)];
          },
          onTouchMove: (e: GestureResponderEvent) => {
            const s = state.current;
            if (s.samples.length && e.nativeEvent.touches.length <= 1) {
              addSample(s.samples, sample(e));
            }
          },
          onTouchEnd: (e: GestureResponderEvent) => {
            const s = state.current;
            if (!s.samples.length) return;
            addSample(s.samples, sample(e));
            blow(readGust(s.samples));
            s.samples = [];
          },
          onTouchCancel: () => {
            const s = state.current;
            // Taken over by Gesture Handler: that gesture reports its own end (see `useLeafGust`).
            s.samples = [];
          },
        };

  // Web sees every drag end through the window listeners, so only phones take reports from gestures.
  const fling = useCallback<Fling>((dx, dy, vx, vy) => {
    if (Platform.OS !== "web") blowRef.current(readFling(dx, dy, vx, vy));
  }, []);

  return (
    <LeafGustContext.Provider value={fling}>
      <View style={{ flex: 1 }} {...touch}>
        {children}
        <View
          {...decorativeA11y}
          onLayout={(e: LayoutChangeEvent) => {
            const { width, height } = e.nativeEvent.layout;
            setSize({ width, height });
          }}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            overflow: "hidden",
            pointerEvents: "none",
            zIndex: 50,
          }}
        >
          {gusts.map((gust) => (
            <View
              key={gust.id}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                pointerEvents: "none",
              }}
            >
              {gust.leaves.map((spec, i) => (
                <Leaf
                  key={i}
                  spec={spec}
                  horizontal={
                    gust.direction === "left" || gust.direction === "right"
                  }
                />
              ))}
            </View>
          ))}
        </View>
      </View>
    </LeafGustContext.Provider>
  );
}
