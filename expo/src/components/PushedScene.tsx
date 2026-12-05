import { Platform, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  Keyframe,
  useReducedMotion,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../theme";
import { BambooCanopy, decorativeA11y, SumiBackdrop } from "./Decor";

// Space between the status bar and every screen's content.
const shellTopSpacer = 42;

// Scenes start at the very top of the screen, so each one reserves the status bar and spacer itself.
// That keeps the top strip part of the scene: it slides with the screen instead of jumping after a swipe-back.
export function useSceneTop() {
  return useSafeAreaInsets().top + shellTopSpacer;
}

const isWeb = Platform.OS === "web";
const slideMs = 280;

// Deeper pages (chat, profile, settings) slide in from the right; sheets (paywall, Likes, payment success) rise
// from the bottom. The native stack gets the same per route through `animation` in app/_layout.tsx.
export type SceneMotion = "push" | "sheet";

// Web's stack has no transition of its own, so pushed scenes animate in and back out on Back, like the native
// stack. Native: left to the stack (no double animation).
function useWebSlide(motion: SceneMotion) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  if (!isWeb) return {};
  if (reduced) {
    return { entering: FadeIn.duration(120), exiting: FadeOut.duration(120) };
  }
  const ease = Easing.out(Easing.cubic);
  const away =
    motion === "sheet"
      ? { translateY: height, translateX: 0 }
      : { translateX: Math.min(width, 448), translateY: 0 };
  const rest = { translateX: 0, translateY: 0 };
  const frame = (t: { translateX: number; translateY: number }) => [
    { translateX: t.translateX },
    { translateY: t.translateY },
  ];
  return {
    entering: new Keyframe({
      0: { transform: frame(away), opacity: 0.6 },
      100: { transform: frame(rest), opacity: 1, easing: ease },
    }).duration(slideMs),
    exiting: new Keyframe({
      0: { transform: frame(rest), opacity: 1 },
      100: { transform: frame(away), opacity: 0.6, easing: ease },
    }).duration(slideMs),
  };
}

type PushedSceneProps = {
  children: React.ReactNode;
  // Calmer surface behind chat messages, top strip included.
  dimmed?: boolean;
  motion?: SceneMotion;
  canopy?: boolean;
};

// Opaque scene for stack-pushed screens: covers the screen underneath once on top, while that
// screen stays visible during the slide / swipe-back.
export function PushedScene({
  children,
  dimmed,
  canopy,
  motion = "push",
}: PushedSceneProps) {
  const sceneTop = useSceneTop();
  const slide = useWebSlide(motion);
  const { colors } = useAppTheme();
  return (
    // Plain style, not className: NativeWind does not style Reanimated's Animated.View, and without flex: 1 the
    // screen collapsed to its content (the chat composer ended up mid-screen).
    <Animated.View
      {...slide}
      style={{
        flex: 1,
        overflow: "hidden",
        backgroundColor: colors.background,
      }}
    >
      <SumiBackdrop />
      {dimmed && (
        <View
          {...decorativeA11y}
          className="pointer-events-none absolute inset-0 bg-background opacity-75"
        />
      )}
      <View className="flex-1" style={{ paddingTop: sceneTop }}>
        {children}
      </View>
      {canopy && <BambooCanopy />}
    </Animated.View>
  );
}
