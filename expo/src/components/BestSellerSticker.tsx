import { useEffect } from "react";
import { Image } from "react-native";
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

const REST_MS = 2600;

// The "Best seller" sticker on a card's top corner (`side`): the best-value coin pack and the Bamboo+ plan. Every few seconds it pulses and
// wiggles to catch the eye; still under reduced motion. Never takes the card's taps.
export function BestSellerSticker({
  side = "left",
}: {
  side?: "left" | "right";
}) {
  // Leans out of the card on either side.
  const tilt = side === "left" ? -12 : 12;
  const { ui } = useAppTheme();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  const wiggle = useSharedValue(0);

  useEffect(() => {
    // Turning reduced motion on while mounted must stop the loop, not just skip starting it.
    if (reduced) {
      cancelAnimation(pulse);
      cancelAnimation(wiggle);
      pulse.set(1);
      wiggle.set(0);
      return;
    }
    const ease = Easing.inOut(Easing.quad);
    pulse.set(
      withRepeat(
        withSequence(
          withDelay(REST_MS, withTiming(1.18, { duration: 180, easing: ease })),
          withTiming(1, { duration: 220, easing: ease }),
          withTiming(1.1, { duration: 140, easing: ease }),
          withTiming(1, { duration: 200, easing: ease }),
        ),
        -1,
      ),
    );
    // Starts with the pulse and fits inside it, so both repeat in step.
    wiggle.set(
      withRepeat(
        withSequence(
          withDelay(REST_MS, withTiming(10, { duration: 90 })),
          withTiming(-10, { duration: 120 }),
          withTiming(7, { duration: 110 }),
          withTiming(-5, { duration: 100 }),
          withTiming(0, { duration: 90 }),
          withTiming(0, { duration: 230 }),
        ),
        -1,
      ),
    );
    return () => {
      cancelAnimation(pulse);
      cancelAnimation(wiggle);
    };
  }, [pulse, wiggle, reduced]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${tilt + wiggle.get()}deg` },
      { scale: pulse.get() },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          top: -ui(21),
          [side]: -ui(8),
          pointerEvents: "none",
        },
        style,
      ]}
    >
      <Image
        accessibilityLabel="Best seller"
        source={require("../../../assets/best_offer.png")}
        resizeMode="contain"
        style={{ width: ui(58), height: ui(58) }}
      />
    </Animated.View>
  );
}
