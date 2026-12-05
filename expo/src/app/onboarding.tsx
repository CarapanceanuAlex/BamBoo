import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Image,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { decorativeA11y } from "../components/Decor";
import { useLeafGust } from "../components/LeafGust";
import { customEmojis, type EmojiName } from "../emojis";
import { useOnboarding } from "../state/onboarding";

const slides: {
  emoji: EmojiName;
  title: string;
  text: string;
}[] = [
  {
    emoji: "inlove",
    title: "Swipe pandas you like",
    text: "Swipe right to like, left to pass, or send a super-like to stand out.",
  },
  {
    emoji: "kissy_with_love",
    title: "Match and chat",
    text: "When the feeling is mutual it is a match. Say hello and start chatting.",
  },
  {
    emoji: "scared_surprised",
    title: "Spot the impostors",
    text: "BamBoo is for giant pandas only, but red pandas sneak in. Report them to keep it honest.",
  },
];

// Three intro slides, shown once per device and again from the welcome screen's "How it works".
export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { markSeen } = useOnboarding();
  const reduced = useReducedMotion();
  const leafGust = useLeafGust();
  // The slide row's x offset in px: follows the finger, then settles on a slide.
  const offset = useSharedValue(0);
  // Measured, so each slide fills the pager exactly.
  const [width, setWidth] = useState(0);
  const [index, setIndexState] = useState(0);
  // The slide shown, readable by the swipe on the UI thread before React re-renders.
  const current = useSharedValue(0);
  const setIndex = (to: number) => {
    current.set(to);
    setIndexState(to);
  };
  const last = index === slides.length - 1;

  const finish = () => {
    markSeen();
    // Opened from the welcome screen there is a screen to go back to; on first launch the welcome screen replaces this one.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onLayout = (event: LayoutChangeEvent) => {
    const w = event.nativeEvent.layout.width;
    setWidth(w);
    // A resize or rotation keeps the current slide in place.
    offset.set(-index * w);
  };

  const settle = (to: number) => {
    "worklet";
    offset.set(
      withTiming(-to * width, {
        duration: reduced ? 0 : 260,
        easing: Easing.out(Easing.cubic),
      }),
    );
  };

  const goTo = (to: number) => {
    setIndex(to);
    settle(to);
  };

  const next = () => {
    if (last) {
      finish();
      return;
    }
    goTo(index + 1);
  };

  // Our own swipe (mouse and touch, web and phones): the slides follow the finger, and a quarter of the width
  // or a quick flick turns the page; a horizontal ScrollView can't be dragged with a mouse on the web.
  const swipe = Gesture.Pan()
    .activeOffsetX([-12, 12])
    .failOffsetY([-20, 20])
    .onUpdate((e) => {
      // Past the first or last slide it only gives a little (rubber band).
      const at = current.get();
      const end = slides.length - 1;
      const pull =
        (at === 0 && e.translationX > 0) || (at === end && e.translationX < 0)
          ? e.translationX / 3
          : e.translationX;
      offset.set(-at * width + pull);
    })
    .onEnd((e) => {
      scheduleOnRN(
        leafGust,
        e.translationX,
        e.translationY,
        e.velocityX,
        e.velocityY,
      );
      const forward = e.translationX < -width / 4 || e.velocityX < -500;
      const back = e.translationX > width / 4 || e.velocityX > 500;
      const at = current.get();
      const to =
        forward && at < slides.length - 1
          ? at + 1
          : back && at > 0
            ? at - 1
            : at;
      settle(to);
      if (to !== at) {
        current.set(to);
        scheduleOnRN(setIndexState, to);
      }
    });

  const rowStyle = useAnimatedStyle(() => ({
    flexDirection: "row",
    transform: [{ translateX: offset.get() }],
  }));

  return (
    <View
      className="flex-1 px-[18px]"
      style={{ paddingBottom: insets.bottom + 16 }}
    >
      <View className="mt-3 h-11 flex-row items-center justify-end">
        {last ? null : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip"
            onPress={finish}
            className="min-h-11 justify-center px-3 active:opacity-80"
          >
            <Text className="text-body font-bold text-primary">Skip</Text>
          </Pressable>
        )}
      </View>
      <GestureDetector gesture={swipe}>
        <View
          onLayout={onLayout}
          // A mouse drag on the web turns the page instead of selecting text.
          style={{ flex: 1, overflow: "hidden", userSelect: "none" }}
        >
          <Animated.View style={[{ flex: 1 }, rowStyle]}>
            {slides.map((slide, i) => (
              <View
                key={slide.title}
                // Only the slide on screen is read out; the others sit off to the side.
                aria-hidden={i !== index}
                importantForAccessibility={
                  i === index ? "auto" : "no-hide-descendants"
                }
                className="items-center justify-center gap-4 px-4"
                style={{ width }}
              >
                <View className="mb-2 items-center">
                  <Image
                    {...decorativeA11y}
                    source={customEmojis[slide.emoji]}
                    resizeMode="contain"
                    style={{ width: 140, height: 140 }}
                  />
                </View>
                <Text
                  accessibilityRole="header"
                  className="text-center text-title font-extrabold text-primary"
                >
                  {slide.title}
                </Text>
                <Text className="text-center text-button leading-6 text-ink">
                  {slide.text}
                </Text>
              </View>
            ))}
          </Animated.View>
        </View>
      </GestureDetector>
      <View
        accessibilityLabel={`Slide ${index + 1} of ${slides.length}`}
        className="mb-5 flex-row items-center justify-center gap-2"
      >
        {slides.map((slide, i) => (
          <View
            key={slide.title}
            className={`h-2 rounded-full ${i === index ? "w-6 bg-primary" : "w-2 bg-border"}`}
          />
        ))}
      </View>
      <Button label={last ? "Get started" : "Next"} onPress={next} />
    </View>
  );
}
