import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "../theme";
import { decorativeA11y } from "./Decor";

// Sparkles around the button: position in % of the button, size in px; `outside` ones sit on the page.
type SparkleSpec = {
  left: number;
  top: number;
  size: number;
  delay: number;
  outside: boolean;
};

const sparkles: readonly SparkleSpec[] = [
  { left: 6, top: -18, size: 12, delay: 0, outside: true },
  { left: 30, top: 18, size: 9, delay: 700, outside: false },
  { left: 58, top: -22, size: 14, delay: 350, outside: true },
  { left: 82, top: 22, size: 10, delay: 1100, outside: false },
  { left: 94, top: -10, size: 11, delay: 1500, outside: true },
  { left: 16, top: 70, size: 8, delay: 1800, outside: false },
  { left: 72, top: 96, size: 12, delay: 900, outside: true },
];

// For a small round host (the nav circle): a few sparkles, all inside it, so nothing spills over its edge.
const compactSparkles: readonly SparkleSpec[] = [
  { left: 18, top: 16, size: 8, delay: 0, outside: false },
  { left: 62, top: 56, size: 9, delay: 600, outside: false },
  { left: 66, top: 14, size: 7, delay: 1200, outside: false },
];

const sparkleMs = 1400;
const shimmerMs = 900;
// Pause between shimmer sweeps.
const shimmerRestMs = 1800;

function Sparkle({ left, top, size, delay, outside }: SparkleSpec) {
  const { colors, ui } = useAppTheme();
  const p = useSharedValue(0);
  useEffect(() => {
    p.set(
      withDelay(
        delay,
        withRepeat(
          withTiming(1, {
            duration: sparkleMs,
            easing: Easing.inOut(Easing.quad),
          }),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(p);
  }, [p, delay]);
  // Twinkle: grow, spin and drift up a little, then vanish.
  const style = useAnimatedStyle(() => {
    const t = p.get();
    const pop = Math.sin(t * Math.PI);
    return {
      opacity: pop,
      transform: [
        { translateY: -8 * t },
        { scale: 0.3 + 0.9 * pop },
        { rotate: `${t * 90}deg` },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        { position: "absolute", left: `${left}%`, top: `${top}%` },
        style,
      ]}
    >
      <MaterialCommunityIcons
        name="star-four-points"
        size={ui(size)}
        // On the gold button a cream glint; on the page around it, gold.
        color={outside ? colors.gold : colors.lanternGlyph}
      />
    </Animated.View>
  );
}

// Shine for purchase buttons and the Bamboon nav circle: a light sweep across the host and sparkles twinkling around it
// (`compact` = a few inside a small round host). Render it first inside the host (its label draws on top). Nothing under reduced motion.
export function Shine({ compact = false }: { compact?: boolean }) {
  const reduced = useReducedMotion();
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    sweep.set(
      withRepeat(
        withSequence(
          withTiming(1, {
            duration: shimmerMs,
            easing: Easing.inOut(Easing.quad),
          }),
          withDelay(shimmerRestMs, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
    return () => cancelAnimation(sweep);
  }, [reduced, sweep]);
  const band = useAnimatedStyle(() => ({
    transform: [
      { translateX: -width * 0.5 + sweep.get() * width * 1.6 },
      { skewX: "-20deg" },
    ],
  }));
  if (reduced) return null;
  return (
    <View
      {...decorativeA11y}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        pointerEvents: "none",
      }}
    >
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          borderRadius: 999,
          overflow: "hidden",
        }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              top: 0,
              bottom: 0,
              width: "28%",
              backgroundColor: colors.lanternGlyph,
              opacity: 0.35,
            },
            band,
          ]}
        />
      </View>
      {(compact ? compactSparkles : sparkles).map((s) => (
        <Sparkle key={`${s.left}-${s.top}`} {...s} />
      ))}
    </View>
  );
}
