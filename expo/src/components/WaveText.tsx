import { useEffect } from "react";
import { Text, View } from "react-native";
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

// One wave every ~2.4s: each letter in turn pops up and wiggles, then the word rests.
const LETTER_STAGGER = 70;
const POP_MS = 140;
const REST_MS = 1600;

function WaveLetter({
  char,
  index,
  count,
  className,
}: {
  char: string;
  index: number;
  count: number;
  className?: string;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    const before = index * LETTER_STAGGER;
    const after = (count - 1 - index) * LETTER_STAGGER + REST_MS;
    const ease = Easing.out(Easing.quad);
    // Every letter's cycle has the same length, so the wave stays in step forever.
    t.set(
      withRepeat(
        withSequence(
          withDelay(before, withTiming(1, { duration: POP_MS, easing: ease })),
          withTiming(-1, { duration: POP_MS, easing: ease }),
          withTiming(0, { duration: POP_MS, easing: ease }),
          withDelay(after, withTiming(0, { duration: 0 })),
        ),
        -1,
      ),
    );
  }, [t, index, count]);
  const style = useAnimatedStyle(() => {
    const v = t.get();
    return {
      transform: [
        { translateY: -2 * Math.max(v, 0) },
        { scale: 1 + 0.35 * Math.abs(v) },
        { rotate: `${v * 12}deg` },
      ],
    };
  });
  return (
    <Animated.View style={style}>
      {/* Animated views ignore className, so the text styles stay on a plain Text. */}
      <Text className={className}>{char === " " ? " " : char}</Text>
    </Animated.View>
  );
}

// A short label whose letters pop and shake one after another (the Shop's "Popular" tag). Still under reduced motion.
export function WaveText({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  if (reduced) return <Text className={className}>{text}</Text>;
  const chars = [...text];
  return (
    // Screen readers get the word once, not letter by letter.
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      className="flex-row"
    >
      {chars.map((char, i) => (
        <WaveLetter
          key={i}
          char={char}
          index={i}
          count={chars.length}
          className={className}
        />
      ))}
    </View>
  );
}
