import * as Haptics from "expo-haptics";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { CurrencyIcon } from "../components/Decor";
import {
  arcPoint,
  bundleCount,
  countUpValue,
  spreadFor,
  type Point,
} from "../bambooFlight";
import { useAppTheme } from "../theme";

const STAGGER_MS = 70;
const FLIGHT_MS = 700;

type Rect = { x: number; y: number; width: number; height: number };

// The counter registers itself here; `bump` plays its landing spring.
export type FlyTarget = {
  view: View | null;
  bump: () => void;
  // Spending: the counter dips and shows "−amount" floating away.
  dip: (amount: number) => void;
};

type FlyRequest = {
  // A view to burst from, or a window rect; without one (or if unmeasurable) the screen centre.
  from?: React.RefObject<View | null> | Rect;
  fromValue: number;
  toValue: number;
};

type Flight = { id: number; from: Point; to: Point; count: number };

type FlyValue = {
  // The number the counters show instead of the wallet's, or null for the real one.
  override: number | null;
  register: (target: FlyTarget) => () => void;
  // Freeze the shown number at `value` before a wallet change lands, so it never flashes the new one.
  hold: (value: number) => void;
  release: () => void;
  // Flies bundles from `from` into the focused counter and counts up fromValue to toValue.
  fly: (request: FlyRequest) => Promise<void>;
  // After a purchase: counts the shown number down from fromValue to toValue.
  drain: (fromValue: number, toValue: number) => void;
};

const DRAIN_STEP_MS = 45;
const DRAIN_MAX_STEPS = 10;

const BambooFlyContext = createContext<FlyValue | null>(null);

// A hidden or detached view may never call back, so measuring gives up after a moment.
const MEASURE_TIMEOUT_MS = 500;
// Longest a held number may stay up if nothing settles it (claim or credit still running).
const HOLD_TIMEOUT_MS = 10_000;

const measure = (view: View | null): Promise<Rect | null> =>
  new Promise((resolve) => {
    if (!view) return resolve(null);
    setTimeout(() => resolve(null), MEASURE_TIMEOUT_MS);
    view.measureInWindow((x, y, width, height) =>
      resolve(
        Number.isFinite(x) && width > 0 && height > 0
          ? { x, y, width, height }
          : null,
      ),
    );
  });

const center = (r: Rect, ox: number, oy: number): Point => ({
  x: r.x - ox + r.width / 2,
  y: r.y - oy + r.height / 2,
});

// Wraps the tabs; the overlay sits above them and below any modal.
export function BambooFlyProvider({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const { ui } = useAppTheme();
  const overlayRef = useRef<View>(null);
  const targetRef = useRef<FlyTarget | null>(null);
  const flightId = useRef(0);
  const safety = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [override, setOverride] = useState<number | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const size = ui(28);

  const clearSafety = () => {
    if (safety.current) clearTimeout(safety.current);
    safety.current = null;
  };
  // Whatever happens, the counters end on the real wallet value.
  useEffect(() => clearSafety, []);

  const register = useCallback((target: FlyTarget) => {
    targetRef.current = target;
    return () => {
      if (targetRef.current === target) targetRef.current = null;
    };
  }, []);

  // Kept in refs so landings read the current flight's numbers.
  const landed = useRef(0);
  const range = useRef({ fromValue: 0, toValue: 0, count: 8 });

  // A new hold supersedes any flight still landing, so its bundles can't change or clear the held number.
  const hold = useCallback((value: number) => {
    const id = ++flightId.current;
    clearSafety();
    setFlight(null);
    setOverride(value);
    safety.current = setTimeout(() => {
      if (id !== flightId.current) return;
      setOverride(null);
    }, HOLD_TIMEOUT_MS);
  }, []);
  const release = useCallback(() => {
    flightId.current++;
    clearSafety();
    setFlight(null);
    setOverride(null);
  }, []);

  const fly = useCallback(
    async ({ from, fromValue, toValue }: FlyRequest) => {
      const id = ++flightId.current;
      clearSafety();
      setFlight(null);
      const target = targetRef.current;
      const [source, dest, overlay] = await Promise.all([
        !from
          ? Promise.resolve(null)
          : "x" in from
            ? Promise.resolve(from)
            : measure(from.current),
        measure(target?.view ?? null),
        measure(overlayRef.current),
      ]);
      // A newer flight or a release took over while measuring.
      if (id !== flightId.current) return;
      if (reduced || !dest || !overlay) {
        setFlight(null);
        setOverride(null);
        return;
      }
      const count = bundleCount(toValue - fromValue);
      landed.current = 0;
      range.current = { fromValue, toValue, count };
      setOverride(fromValue);
      setFlight({
        id,
        count,
        from: source
          ? center(source, overlay.x, overlay.y)
          : { x: overlay.width / 2, y: overlay.height / 2 },
        to: center(dest, overlay.x, overlay.y),
      });
      safety.current = setTimeout(
        () => {
          if (id !== flightId.current) return;
          setFlight(null);
          setOverride(null);
        },
        (count - 1) * STAGGER_MS + FLIGHT_MS + 600,
      );
    },
    [reduced],
  );

  const onLand = useCallback((id: number) => {
    if (id !== flightId.current) return;
    landed.current += 1;
    const { fromValue, toValue, count } = range.current;
    if (Platform.OS !== "web") void Haptics.selectionAsync();
    targetRef.current?.bump();
    if (landed.current >= count) {
      clearSafety();
      setFlight(null);
      setOverride(null);
      return;
    }
    setOverride(countUpValue(fromValue, toValue, landed.current, count));
  }, []);

  const drain = useCallback(
    (fromValue: number, toValue: number) => {
      const id = ++flightId.current;
      clearSafety();
      setFlight(null);
      const steps = Math.min(DRAIN_MAX_STEPS, Math.abs(fromValue - toValue));
      if (reduced || steps === 0) {
        setOverride(null);
        return;
      }
      targetRef.current?.dip(fromValue - toValue);
      if (Platform.OS !== "web")
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      let step = 0;
      const tick = () => {
        if (id !== flightId.current) return;
        step += 1;
        if (step >= steps) {
          safety.current = null;
          setOverride(null);
          return;
        }
        setOverride(countUpValue(fromValue, toValue, step, steps));
        safety.current = setTimeout(tick, DRAIN_STEP_MS);
      };
      setOverride(fromValue);
      safety.current = setTimeout(tick, DRAIN_STEP_MS);
    },
    [reduced],
  );

  const value = useMemo<FlyValue>(
    () => ({ override, register, hold, release, fly, drain }),
    [override, register, hold, release, fly, drain],
  );

  return (
    <BambooFlyContext value={value}>
      <View className="flex-1">
        {children}
        <View
          ref={overlayRef}
          collapsable={false}
          {...{ accessible: false, importantForAccessibility: "no" }}
          style={[
            StyleSheet.absoluteFill,
            { pointerEvents: "none", zIndex: 50 },
          ]}
        >
          {flight
            ? Array.from({ length: flight.count }, (_, i) => (
                <Bundle
                  key={`${flight.id}-${i}`}
                  from={flight.from}
                  to={flight.to}
                  index={i}
                  total={flight.count}
                  size={size}
                  onLand={() => onLand(flight.id)}
                />
              ))
            : null}
        </View>
      </View>
    </BambooFlyContext>
  );
}

function Bundle({
  from,
  to,
  index,
  total,
  size,
  onLand,
}: {
  from: Point;
  to: Point;
  index: number;
  total: number;
  size: number;
  onLand: () => void;
}) {
  const progress = useSharedValue(0);
  const side = spreadFor(index, total) * 90;
  const lift = 70 + (index % 3) * 25;

  useEffect(() => {
    progress.set(
      withDelay(
        index * STAGGER_MS,
        withTiming(
          1,
          { duration: FLIGHT_MS, easing: Easing.inOut(Easing.quad) },
          (finished) => {
            if (finished) scheduleOnRN(onLand);
          },
        ),
      ),
    );
    // Runs once per bundle; a new flight remounts it by key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const style = useAnimatedStyle(() => {
    const t = progress.get();
    const p = arcPoint(from, to, t, lift, side);
    return {
      opacity: t > 0 ? 1 : 0,
      transform: [
        { translateX: p.x - size / 2 },
        { translateY: p.y - size / 2 },
        { scale: 1 - 0.4 * t },
      ],
    };
  });

  return (
    <Animated.View style={[{ position: "absolute", left: 0, top: 0 }, style]}>
      <CurrencyIcon kind="bamboo" size={size} />
    </Animated.View>
  );
}

export function useBambooFly(): FlyValue {
  const value = useContext(BambooFlyContext);
  if (!value)
    throw new Error("useBambooFly must be used inside BambooFlyProvider");
  return value;
}
