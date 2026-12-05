import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Image } from "react-native";
import Animated, {
  useReducedMotion,
  type SharedValue,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { customEmojis, type EmojiName } from "../emojis";
import type { SwipeDirection } from "../types";
import { decorativeA11y } from "./Decor";

const duration = 700;

type Particle = {
  // Start point as a percentage of the deck, then travel in px.
  left: `${number}%`;
  top: `${number}%`;
  dx: number;
  dy: number;
  size: number;
  spin: number;
  grow: number;
};

// Fixed layouts (no randomness) so a burst looks the same on every render.
function makeParticles(direction: SwipeDirection): Particle[] {
  if (direction === "like") {
    // Happy pandas spray out toward the right.
    return Array.from({ length: 8 }, (_, i) => {
      const angle = ((i - 3.5) / 3.5) * 55 * (Math.PI / 180);
      const dist = 110 + (i % 3) * 40;
      return {
        left: "75%",
        top: "50%",
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 24 + (i % 3) * 6,
        spin: (i % 2 ? 1 : -1) * 120,
        grow: 1,
      };
    });
  }
  if (direction === "superlike") {
    // In-love pandas rise from the bottom centre.
    return Array.from({ length: 8 }, (_, i) => {
      const angle = (-90 + (i - 3.5) * 14) * (Math.PI / 180);
      const dist = 150 + (i % 3) * 50;
      return {
        left: "50%",
        top: "65%",
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist,
        size: 22 + (i % 3) * 8,
        spin: (i % 2 ? 1 : -1) * 90,
        grow: 1,
      };
    });
  }
  // Sad pandas droop out toward the left.
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (180 + ((i - 2.5) / 2.5) * 40) * (Math.PI / 180);
    const dist = 90 + (i % 3) * 35;
    return {
      left: "25%",
      top: "45%",
      dx: Math.cos(angle) * dist,
      // Extra drop so they sink rather than fly.
      dy: Math.sin(angle) * dist + 40,
      size: 26 + (i % 3) * 6,
      spin: (i % 2 ? 1 : -1) * 20,
      grow: 1,
    };
  });
}

// Pass = sad, like = happy, super-like = in love.
const burstEmoji: Record<SwipeDirection, EmojiName> = {
  pass: "sad",
  like: "happy",
  superlike: "inlove",
};

function BurstParticle({
  p,
  t,
  emoji,
}: {
  p: Particle;
  t: SharedValue<number>;
  emoji: EmojiName;
}) {
  const style = useAnimatedStyle(() => {
    const v = t.get();
    return {
      opacity: interpolate(v, [0, 0.15, 1], [0, 1, 0]),
      transform: [
        { translateX: p.dx * v },
        { translateY: p.dy * v },
        { rotate: `${p.spin * v}deg` },
        { scale: interpolate(v, [0, 1], [0.4, p.grow]) },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: p.left,
          top: p.top,
          marginLeft: -p.size / 2,
          marginTop: -p.size / 2,
        },
        style,
      ]}
    >
      <Image
        source={customEmojis[emoji]}
        style={{ width: p.size, height: p.size }}
      />
    </Animated.View>
  );
}

// One short burst over the deck; the deck unmounts it through onDone.
export function SwipeBurst({
  id,
  direction,
  onDone,
}: {
  id: number;
  direction: SwipeDirection;
  // Must be stable, or the animation restarts.
  onDone: (id: number) => void;
}) {
  const t = useSharedValue(0);
  const particles = useMemo(() => makeParticles(direction), [direction]);
  useEffect(() => {
    t.set(
      withTiming(1, { duration }, (finished) => {
        if (finished) scheduleOnRN(onDone, id);
      }),
    );
  }, [t, id, onDone]);

  return (
    <Animated.View
      {...decorativeA11y}
      style={{
        pointerEvents: "none",
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
      }}
    >
      {particles.map((p, i) => (
        <BurstParticle key={i} p={p} t={t} emoji={burstEmoji[direction]} />
      ))}
    </Animated.View>
  );
}

// Bursts live in a parent that stays mounted, so the last swipe's burst outlives the deck.
export function useSwipeBursts(): {
  fire: (direction: SwipeDirection) => void;
  layer: ReactNode;
} {
  const reduced = useReducedMotion();
  const [bursts, setBursts] = useState<
    { id: number; direction: SwipeDirection }[]
  >([]);
  const nextId = useRef(0);
  const remove = useCallback(
    (id: number) => setBursts((all) => all.filter((b) => b.id !== id)),
    [],
  );
  // No burst with reduced motion; each swipe gets its own keyed burst.
  const fire = useCallback(
    (direction: SwipeDirection) => {
      if (!reduced)
        setBursts((all) => [...all, { id: ++nextId.current, direction }]);
    },
    [reduced],
  );
  const layer = bursts.map((b) => (
    <SwipeBurst key={b.id} id={b.id} direction={b.direction} onDone={remove} />
  ));
  return { fire, layer };
}
