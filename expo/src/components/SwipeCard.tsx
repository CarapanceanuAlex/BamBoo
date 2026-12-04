import type { Ref } from "react";
import { useImperativeHandle } from "react";
import { Text, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import type { Panda } from "../types";
import { decorativeA11y } from "./Decor";
import { PandaCard } from "./PandaCard";

export type SwipeDirection = "like" | "pass";
export type SwipeCardHandle = { swipe: (direction: SwipeDirection) => void };

type SwipeCardProps = {
  panda: Panda;
  onSwiped: (direction: SwipeDirection) => void;
  ref?: Ref<SwipeCardHandle>;
};

// Matches the shell's max width in the root layout.
const maxWidth = 448;
const commitRatio = 0.3;
const commitVelocity = 800;

const stampBase = "rounded-[7px] border-4 bg-card px-3 py-1";

export function SwipeCard({ panda, onSwiped, ref }: SwipeCardProps) {
  const { width } = useWindowDimensions();
  const span = Math.min(width, maxWidth);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const flying = useSharedValue(false);

  const flyOff = (direction: SwipeDirection) => {
    "worklet";
    if (flying.get()) return;
    flying.set(true);
    const sign = direction === "like" ? 1 : -1;
    x.set(
      withTiming(sign * span * 1.5, { duration: 250 }, (finished) => {
        // Commit on the JS thread; the card unmounts once the deck updates.
        if (finished) scheduleOnRN(onSwiped, direction);
      }),
    );
  };

  useImperativeHandle(ref, () => ({ swipe: flyOff }));

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      if (flying.get()) return;
      x.set(e.translationX);
      y.set(e.translationY);
    })
    .onEnd((e) => {
      if (flying.get()) return;
      const far = Math.abs(e.translationX) > span * commitRatio;
      const fast = Math.abs(e.velocityX) > commitVelocity;
      if (far || fast) {
        const dir = far ? e.translationX : e.velocityX;
        flyOff(dir > 0 ? "like" : "pass");
      } else {
        x.set(withSpring(0));
        y.set(withSpring(0));
      }
    });

  const cardStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { translateY: y.get() },
      { rotate: `${x.get() / 20}deg` },
    ],
  }));
  const likeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [0, span * commitRatio], [0, 1], "clamp"),
  }));
  const passStyle = useAnimatedStyle(() => ({
    opacity: interpolate(x.get(), [-span * commitRatio, 0], [1, 0], "clamp"),
  }));

  const label = `${panda.name}, ${panda.age}, ${panda.distanceKm} km away in ${panda.location}. ${panda.trait ?? ""} ${panda.bio} Interests: ${panda.interests.join(", ")}.`;

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        accessibilityLabel={label}
        accessibilityActions={[
          { name: "like", label: `Like ${panda.name}` },
          { name: "pass", label: `Pass on ${panda.name}` },
        ]}
        // Only our own actions: a platform action like "activate" must not count as a pass.
        onAccessibilityAction={(e) => {
          const action = e.nativeEvent.actionName;
          if (action === "like" || action === "pass") flyOff(action);
        }}
        // The card itself takes the pointer, so the gesture never captures the photo or text inside;
        // on web a native image drag there cancelled the pointer and threw "Invalid pointer id".
        pointerEvents="box-only"
        style={[
          {
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            userSelect: "none",
          },
          cardStyle,
        ]}
      >
        <PandaCard panda={panda} bioLines={3} />
        <Animated.View
          pointerEvents="none"
          {...decorativeA11y}
          style={[{ position: "absolute", top: 32, left: 24 }, likeStyle]}
        >
          <View className={`${stampBase} -rotate-12 border-primary`}>
            <Text className="text-[28px] font-extrabold text-primary">
              LIKE
            </Text>
          </View>
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          {...decorativeA11y}
          style={[{ position: "absolute", top: 32, right: 24 }, passStyle]}
        >
          <View className={`${stampBase} rotate-12 border-danger`}>
            <Text className="text-[28px] font-extrabold text-danger">PASS</Text>
          </View>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}
