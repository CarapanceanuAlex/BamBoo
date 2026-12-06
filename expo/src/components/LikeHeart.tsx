import { MaterialCommunityIcons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform, Pressable, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "../theme";

const BURST_MS = 650;
// Little hearts fan out mostly upwards: angle in degrees (0 = right, -90 = up), distance, size and spin.
const particles = [
  { angle: -160, distance: 20, size: 9, spin: -25 },
  { angle: -125, distance: 26, size: 11, spin: -10 },
  { angle: -95, distance: 30, size: 12, spin: 5 },
  { angle: -65, distance: 26, size: 10, spin: 15 },
  { angle: -30, distance: 21, size: 9, spin: 25 },
  { angle: 10, distance: 16, size: 7, spin: 30 },
  { angle: 190, distance: 16, size: 7, spin: -30 },
];

function Particle({
  spec,
  color,
}: {
  spec: (typeof particles)[number];
  color: string;
}) {
  const { ui } = useAppTheme();
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(
      withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) }),
    );
  }, [t]);
  const rad = (spec.angle * Math.PI) / 180;
  const dx = Math.cos(rad) * ui(spec.distance);
  const dy = Math.sin(rad) * ui(spec.distance);
  const style = useAnimatedStyle(() => {
    const v = t.get();
    return {
      opacity: v < 0.6 ? 1 : 1 - (v - 0.6) / 0.4,
      transform: [
        { translateX: dx * v },
        // A little float upwards on top of the fan-out.
        { translateY: dy * v - ui(6) * v },
        { scale: v < 0.25 ? v / 0.25 : 1 - 0.3 * v },
        { rotate: `${spec.spin * v}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[{ position: "absolute" }, style]}>
      <MaterialCommunityIcons name="heart" size={ui(spec.size)} color={color} />
    </Animated.View>
  );
}

// The like button beside a panda's message, a Bamboon post or a comment: liking pops the heart and bursts little hearts out of it
// (a plain swap under reduced motion).
export function LikeHeart({
  liked,
  onToggle,
  subject = "message",
  size = 18,
  disabled = false,
}: {
  liked: boolean;
  onToggle: () => void;
  // Read by screen readers: "Like <subject>".
  subject?: string;
  size?: number;
  disabled?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  const reduced = useReducedMotion();
  // Bumped on every like; a new key replays the burst.
  const [burst, setBurst] = useState(0);
  const pop = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pop.get() }],
  }));

  const press = () => {
    if (!liked && !reduced) {
      setBurst((n) => n + 1);
      pop.set(
        withSequence(
          withTiming(0.6, { duration: 80 }),
          withSpring(1, { damping: 6, stiffness: 320, mass: 0.6 }),
        ),
      );
      if (Platform.OS !== "web") {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    }
    onToggle();
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={liked ? `Unlike ${subject}` : `Like ${subject}`}
      accessibilityState={{ selected: liked, disabled }}
      disabled={disabled}
      hitSlop={10}
      onPress={press}
      className={`mb-1 items-center justify-center active:opacity-80 ${disabled ? "opacity-40" : ""}`}
    >
      {burst > 0 && liked ? (
        // Centred on the heart; never takes touches.
        <View
          key={burst}
          style={{
            position: "absolute",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          {particles.map((spec, i) => (
            <Particle key={i} spec={spec} color={colors.lucky} />
          ))}
        </View>
      ) : null}
      <Animated.View style={popStyle}>
        <MaterialCommunityIcons
          name={liked ? "heart" : "heart-outline"}
          size={ui(size)}
          color={liked ? colors.lucky : colors.muted}
        />
      </Animated.View>
    </Pressable>
  );
}
