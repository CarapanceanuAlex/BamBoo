import { useRouter } from "expo-router";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Button } from "../components/Button";
import { decorativeA11y } from "../components/Decor";
import { PagerDots, SwipePager } from "../components/SwipePager";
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
  const [index, setIndex] = useState(0);
  const last = index === slides.length - 1;

  const finish = () => {
    markSeen();
    // Opened from the welcome screen there is a screen to go back to; on first launch the welcome screen replaces this one.
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const next = () => (last ? finish() : setIndex(index + 1));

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
      <SwipePager
        index={index}
        onIndexChange={setIndex}
        style={{ flex: 1 }}
        pages={slides.map((slide) => (
          <View
            key={slide.title}
            className="flex-1 items-center justify-center gap-4 px-4"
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
      />
      <View className="mb-5">
        <PagerDots count={slides.length} index={index} />
      </View>
      <Button label={last ? "Get started" : "Next"} onPress={next} />
    </View>
  );
}
