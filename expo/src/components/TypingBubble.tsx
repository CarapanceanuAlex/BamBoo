import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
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
import type { Panda } from "../types";
import { PandaAvatar } from "./PandaAvatar";

const DOT_MS = 280;
const STAGGER_MS = 150;

function Dot({ index, still }: { index: number; still: boolean }) {
  const { colors, ui } = useAppTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    const ease = Easing.inOut(Easing.quad);
    // Same cycle length for every dot, so they stay in a wave.
    t.set(
      withRepeat(
        withSequence(
          withDelay(
            index * STAGGER_MS,
            withTiming(1, { duration: DOT_MS, easing: ease }),
          ),
          withTiming(0, { duration: DOT_MS, easing: ease }),
          withDelay(
            (2 - index) * STAGGER_MS + 300,
            withTiming(0, { duration: 0 }),
          ),
        ),
        -1,
      ),
    );
  }, [t, index, still]);
  const size = ui(7);
  const style = useAnimatedStyle(() => ({
    opacity: 0.4 + 0.6 * t.get(),
    transform: [{ translateY: -ui(4) * t.get() }],
  }));
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.muted,
        },
        style,
      ]}
    />
  );
}

// The panda's avatar and a bubble of three bouncing dots, where its reply will appear (dots stay still under reduced motion).
export function TypingBubble({
  panda,
}: {
  panda: Pick<Panda, "name" | "photos">;
}) {
  const reduced = useReducedMotion();
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${panda.name} is typing`}
      className="flex-row items-end gap-2"
    >
      <PandaAvatar panda={panda} />
      <View className="h-11 flex-row items-center gap-1.5 rounded-2xl border border-border bg-card px-4">
        {[0, 1, 2].map((i) => (
          <Dot key={i} index={i} still={reduced} />
        ))}
      </View>
    </View>
  );
}
