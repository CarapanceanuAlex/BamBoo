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
import {
  BambooCanopy,
  decorativeA11y,
  shellTopSpacer,
  SumiBackdrop,
  TopFade,
} from "./Decor";

// Scenes start at the very top of the screen, so each one reserves the status bar and spacer itself.
// That keeps the top strip part of the scene: it slides with the screen instead of jumping after a swipe-back.
export function useSceneTop() {
  return useSafeAreaInsets().top + shellTopSpacer;
}

// For a page's main vertical ScrollView in a scene that doesn't pad the top (tabs, `padTop={false}` pushed pages):
// it pads its content by the strip, so content scrolls up under the faded `TopFade` instead of being cut at the strip's lower edge. At rest the content
// sits where it did. `pad(n)` = the top padding to use (strip + the page's own top padding).
export function useScrollUnderTop() {
  const top = useSceneTop();
  return {
    pad: (extra = 0) => top + extra,
    scrollProps: {
      scrollIndicatorInsets: { top },
    },
  };
}

const isWeb = Platform.OS === "web";
const slideMs = 280;

// Web: pages (chat, profile, settings) fade in with a small rise; sheets (paywall, Likes, payment success) rise
// from the bottom. Phones use the platform push (from the right) and `slide_from_bottom` for sheets, set in
// app/_layout.tsx.
// "grow": New post, which grows out of the nav "+" (bottom centre) on the web.
export type SceneMotion = "push" | "sheet" | "grow";

// Web's stack has no transition of its own, so pushed scenes animate in and back out on Back, like the native
// stack. Native: left to the stack (no double animation).
function useWebSlide(motion: SceneMotion) {
  const reduced = useReducedMotion();
  const { height } = useWindowDimensions();
  if (!isWeb) return {};
  if (reduced) {
    return { entering: FadeIn.duration(120), exiting: FadeOut.duration(120) };
  }
  const ease = Easing.out(Easing.cubic);
  // Pages: a short fade with a small rise, like Instagram on the web; sheets rise from the bottom.
  if (motion === "push") {
    return {
      entering: new Keyframe({
        0: { transform: [{ translateY: 8 }], opacity: 0 },
        100: { transform: [{ translateY: 0 }], opacity: 1, easing: ease },
      }).duration(180),
      exiting: FadeOut.duration(120),
    };
  }
  if (motion === "grow") {
    const small = [{ translateY: 40 }, { scale: 0.85 }];
    const rest = [{ translateY: 0 }, { scale: 1 }];
    return {
      entering: new Keyframe({
        0: { transform: small, opacity: 0 },
        100: { transform: rest, opacity: 1, easing: ease },
      }).duration(slideMs),
      exiting: new Keyframe({
        0: { transform: rest, opacity: 1 },
        100: {
          transform: small,
          opacity: 0,
          easing: Easing.in(Easing.cubic),
        },
      }).duration(200),
    };
  }
  const away = { translateY: height, translateX: 0 };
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
  // False for pages that scroll under the top strip and reserve it in their scroll content.
  padTop?: boolean;
};

// Opaque scene for stack-pushed screens: covers the screen underneath once on top, while that
// screen stays visible during the slide / swipe-back.
export function PushedScene({
  children,
  dimmed,
  canopy,
  motion = "push",
  padTop = true,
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
        ...(motion === "grow" ? { transformOrigin: "50% 100%" } : {}),
      }}
    >
      <SumiBackdrop />
      {dimmed && (
        <View
          {...decorativeA11y}
          className="pointer-events-none absolute inset-0 bg-background opacity-75"
        />
      )}
      <View className="flex-1" style={{ paddingTop: padTop ? sceneTop : 0 }}>
        {children}
      </View>
      <TopFade />
      {canopy && <BambooCanopy />}
    </Animated.View>
  );
}
