import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect } from "react";
import { AccessibilityInfo, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useNotifications, type BannerItem } from "../state/notifications";
import { shadowStyle, useAppTheme } from "../theme";
import { CurrencyIcon } from "./Decor";
import { useLeafGust } from "./LeafGust";
import { PandaAvatar } from "./PandaAvatar";
import { useSceneTop } from "./PushedScene";

const SHOW_MS = 4000;
const enterMs = 280;
const exitMs = 180;

function BannerIcon({ item }: { item: BannerItem }) {
  const { colors, ui } = useAppTheme();
  if (item.panda) return <PandaAvatar panda={item.panda} size={44} />;
  if (item.kind === "earnings")
    return <CurrencyIcon kind="coin" size={ui(40)} />;
  return (
    <MaterialCommunityIcons
      name={item.kind === "superLike" ? "star" : "heart"}
      size={ui(36)}
      color={colors.gold}
    />
  );
}

// One banner at a time: slides down under the status bar (a fade under reduced motion), hides after 4 seconds, a tap
// opens its page, a drag up sends it away. Only the card takes touches.
function Banner({ item }: { item: BannerItem }) {
  const { dismissBanner, openBanner } = useNotifications();
  const reduced = useReducedMotion();
  const leafGust = useLeafGust();
  const { colors, ui } = useAppTheme();
  const sceneTop = useSceneTop();
  const away = sceneTop + ui(110);
  // 0 = hidden, 1 = shown; drag is the finger's pull upward.
  const shown = useSharedValue(0);
  const drag = useSharedValue(0);
  const { key } = item;

  const leave = () => {
    shown.set(
      withTiming(0, { duration: reduced ? 120 : exitMs }, (finished) => {
        if (finished) scheduleOnRN(dismissBanner, key);
      }),
    );
  };

  useEffect(() => {
    shown.set(
      withTiming(1, {
        duration: reduced ? 150 : enterMs,
        easing: Easing.out(Easing.cubic),
      }),
    );
    AccessibilityInfo.announceForAccessibility(`${item.title}. ${item.body}`);
    const timer = setTimeout(leave, SHOW_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per banner (it is keyed)
  }, []);

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .onUpdate((e) => {
      drag.set(Math.min(0, e.translationY));
    })
    .onEnd((e) => {
      scheduleOnRN(
        leafGust,
        e.translationX,
        e.translationY,
        e.velocityX,
        e.velocityY,
      );
      if (e.translationY < -30 || e.velocityY < -500) {
        scheduleOnRN(dismissBanner, key);
      } else {
        drag.set(withTiming(0, { duration: reduced ? 0 : 150 }));
      }
    });
  const tap = Gesture.Tap().onEnd((_e, success) => {
    if (success) scheduleOnRN(openBanner, key);
  });

  const style = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [
      {
        translateY: reduced ? 0 : (shown.get() - 1) * away + drag.get(),
      },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 12,
          right: 12,
          top: sceneTop,
          zIndex: 50,
          pointerEvents: "auto",
        },
        style,
      ]}
    >
      <GestureDetector gesture={Gesture.Race(pan, tap)}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${item.title}. ${item.body}`}
          className="flex-row items-center gap-3 rounded-[7px] border-2 border-primary bg-card p-3"
          style={{
            boxShadow: shadowStyle(colors.shadow, {
              y: 5,
              blur: 9,
              opacity: 0.1,
            }),
            userSelect: "none",
          }}
        >
          <BannerIcon item={item} />
          <View className="flex-1">
            <Text
              className="text-body font-extrabold text-ink"
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <Text className="text-caption text-muted" numberOfLines={1}>
              {item.body}
            </Text>
          </View>
        </View>
      </GestureDetector>
    </Animated.View>
  );
}

export function NotificationBanner() {
  const { banner } = useNotifications();
  // Keyed, so each queued notification gets its own fresh animation and timer.
  return banner ? <Banner key={banner.key} item={banner} /> : null;
}
