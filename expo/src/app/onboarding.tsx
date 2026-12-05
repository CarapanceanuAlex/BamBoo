import { useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { decorativeA11y, InkSeal } from "../components/Decor";
import { customEmojis, type EmojiName } from "../emojis";
import { useOnboarding } from "../state/onboarding";

const slides: {
  emoji: EmojiName;
  glyph: string;
  title: string;
  text: string;
}[] = [
  {
    emoji: "inlove",
    glyph: "選",
    title: "Swipe pandas you like",
    text: "Swipe right to like, left to pass, or send a super-like to stand out.",
  },
  {
    emoji: "kissy_with_love",
    glyph: "縁",
    title: "Match and chat",
    text: "When the feeling is mutual it is a match. Say hello and start chatting.",
  },
  {
    emoji: "scared_surprised",
    glyph: "偽",
    title: "Spot the impostors",
    text: "BamBoo is for giant pandas only, but red pandas sneak in. Report them to keep it honest.",
  },
];

// Three intro slides, shown once per device and again from the welcome screen's "How it works".
export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { markSeen } = useOnboarding();
  const scroll = useRef<ScrollView>(null);
  // Measured, so each slide fills the pager exactly.
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const last = index === slides.length - 1;

  const finish = () => {
    markSeen();
    // Opened from the welcome screen there is a screen to go back to; on first launch the welcome screen replaces this one.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const onLayout = (event: LayoutChangeEvent) =>
    setWidth(event.nativeEvent.layout.width);

  const onScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) {
      setIndex(Math.round(event.nativeEvent.contentOffset.x / width));
    }
  };

  const next = () => {
    if (last) {
      finish();
      return;
    }
    scroll.current?.scrollTo({ x: width * (index + 1), animated: true });
    setIndex(index + 1);
  };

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
            <Text className="text-[15px] font-bold text-primary">Skip</Text>
          </Pressable>
        )}
      </View>
      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onLayout={onLayout}
        onMomentumScrollEnd={onScrollEnd}
        className="flex-1"
      >
        {slides.map((slide) => (
          <View
            key={slide.title}
            className="items-center justify-center gap-4 px-4"
            style={{ width }}
          >
            <View className="mb-2 items-center gap-3">
              <InkSeal glyph={slide.glyph} />
              <Image
                {...decorativeA11y}
                source={customEmojis[slide.emoji]}
                resizeMode="contain"
                style={{ width: 140, height: 140 }}
              />
            </View>
            <Text
              accessibilityRole="header"
              className="text-center text-[29px] font-extrabold text-primary"
            >
              {slide.title}
            </Text>
            <Text className="text-center text-[16px] leading-6 text-ink">
              {slide.text}
            </Text>
          </View>
        ))}
      </ScrollView>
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
