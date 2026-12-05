import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { View, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

import { burstMaxMs, risingPieces, type RiseSpec } from "../currencyBurst";
import { useAppTheme } from "../theme";
import { CurrencyIcon, decorativeA11y, type CurrencyKind } from "./Decor";

type Burst = (kind: CurrencyKind) => void;
const CurrencyBurstContext = createContext<Burst>(() => {});

// Celebrate a purchase: `useCurrencyBurst()("lantern")` sends a rising swarm of that currency up the screen.
export function useCurrencyBurst() {
  return useContext(CurrencyBurstContext);
}

const maxBursts = 3;

function Piece({ spec, kind }: { spec: RiseSpec; kind: CurrencyKind }) {
  const p = useSharedValue(0);
  const { delay, duration } = spec;
  useEffect(() => {
    p.set(
      withDelay(
        delay,
        withTiming(1, { duration, easing: Easing.out(Easing.cubic) }),
      ),
    );
    return () => cancelAnimation(p);
  }, [p, delay, duration]);
  const style = useAnimatedStyle(() => {
    const t = p.get();
    return {
      // Hidden while it waits, then fades in fast and out near the top.
      opacity: t < 0.06 ? t / 0.06 : t > 0.75 ? (1 - t) / 0.25 : 1,
      transform: [
        {
          translateX: spec.x + spec.sway * Math.sin(t * Math.PI * spec.waves),
        },
        { translateY: spec.fromY + (spec.toY - spec.fromY) * t },
        { rotate: `${spec.startAngle + spec.spin * t}deg` },
        { scale: 0.7 + 0.3 * Math.min(1, t * 4) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: "absolute", left: 0, top: 0, pointerEvents: "none" },
        style,
      ]}
    >
      <CurrencyIcon kind={kind} size={spec.size} />
    </Animated.View>
  );
}

// Overlay for purchase bursts above every screen; it never takes touches and is off under reduced motion.
export function CurrencyBurst({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const { ui } = useAppTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [bursts, setBursts] = useState<
    { id: number; kind: CurrencyKind; pieces: RiseSpec[] }[]
  >([]);
  const state = useRef({
    nextId: 0,
    timers: new Set<ReturnType<typeof setTimeout>>(),
  });

  useEffect(() => {
    const timers = state.current.timers;
    return () => timers.forEach(clearTimeout);
  }, []);

  // Latest size, motion setting and UI scale, read at call time: a caller that kept an older `burst` (the pack
  // purchase resuming after a web redirect) still gets the measured overlay. The function itself never changes.
  const latest = useRef({ reduced, size, ui });
  useEffect(() => {
    latest.current = { reduced, size, ui };
  });

  const burst = useCallback<Burst>((kind) => {
    const { reduced, size, ui } = latest.current;
    if (reduced || !size.width) return;
    const s = state.current;
    const id = s.nextId++;
    const pieces = risingPieces(size.width, size.height).map((piece) => ({
      ...piece,
      size: ui(piece.size),
    }));
    setBursts((prev) => [...prev, { id, kind, pieces }].slice(-maxBursts));
    const timer = setTimeout(() => {
      s.timers.delete(timer);
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, burstMaxMs + 100);
    s.timers.add(timer);
  }, []);

  return (
    <CurrencyBurstContext.Provider value={burst}>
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
          zIndex: 40,
        }}
      >
        {bursts.map((b) =>
          b.pieces.map((spec, i) => (
            <Piece key={`${b.id}-${i}`} spec={spec} kind={b.kind} />
          )),
        )}
      </View>
    </CurrencyBurstContext.Provider>
  );
}
