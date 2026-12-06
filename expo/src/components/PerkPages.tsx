import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { Image, Text, View } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { useAppTheme } from "../theme";
import { downgradeTween, tweenValue, upgradeTween } from "../perkValue";
import { perks } from "../tiers";
import type { Perk, TierId, UnsplashPhoto } from "../types";
import { decorativeA11y } from "./Decor";
import { PhotoCredit } from "./PandaCard";

// Full-screen perk pages (payment success, leaving a plan): a panda photo on top, the perk below.

// A panda photo filling the top of a page, with its Unsplash credit (required wherever it shows).
export function PagePhoto({ photo }: { photo: UnsplashPhoto }) {
  return (
    <View className="w-full flex-1 gap-1" style={{ minHeight: 120 }}>
      <Image
        source={{ uri: photo.url }}
        accessibilityLabel={photo.alt}
        resizeMode="cover"
        style={{ flex: 1, width: "100%", borderRadius: 7 }}
      />
      <PhotoCredit photo={photo} links />
    </View>
  );
}

const STEPS = 20;
const STEP_MS = 40;

// The perk's value line, animated once when its page is first on screen (`active`): counting up in green on an
// upgrade (then a pop), counting down while turning from ink to red, with a small shake once it lands, when switching down. Final text under reduced motion.
function PerkValue({
  id,
  tier,
  losing,
  active,
}: {
  id: Perk;
  tier: TierId;
  losing: boolean;
  active: boolean;
}) {
  const reduced = useReducedMotion();
  const values = perks[id].values;
  const planValue = values[tier] ?? "";
  const final = losing
    ? values.free
      ? `Back to ${values.free}`
      : "Gone on Free"
    : planValue;
  const tween = losing
    ? downgradeTween(planValue, values.free)
    : upgradeTween(values.free, planValue);
  const [counted, setCounted] = useState(() =>
    tween ? tween.render(tween.from) : final,
  );
  const shown = reduced ? final : counted;
  // 0 → 1 over the count; a downgrade's text turns from ink to red as it drops.
  const [progress, setProgress] = useState(tween ? 0 : 1);
  const { colors } = useAppTheme();
  const downColor = interpolateColor(
    reduced ? 1 : progress,
    [0, 1],
    [colors.ink, colors.danger],
  );
  // Plays once per page, the first time it is on screen.
  const played = useRef(false);
  const shake = useSharedValue(0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (!active || played.current || reduced) return;
    played.current = true;
    const kick = () => {
      if (losing) {
        shake.set(
          withSequence(
            withTiming(-4, { duration: 50 }),
            withTiming(4, { duration: 60 }),
            withTiming(-2, { duration: 60 }),
            withTiming(0, { duration: 50 }),
          ),
        );
      } else {
        pop.set(
          withSequence(
            withTiming(1.25, { duration: 120 }),
            withSpring(1, { damping: 7, stiffness: 260 }),
          ),
        );
      }
    };
    if (!tween) {
      kick();
      return;
    }
    let step = 0;
    const timer = setInterval(() => {
      step += 1;
      const n = tweenValue(tween.from, tween.to, step, STEPS);
      if (step >= STEPS) {
        clearInterval(timer);
        setCounted(tween.final);
        setProgress(1);
        kick();
      } else {
        setCounted(tween.render(n));
        setProgress(step / STEPS);
      }
    }, STEP_MS);
    // Swiped away mid-count: land on the final value rather than freezing halfway.
    return () => {
      clearInterval(timer);
      setCounted(tween.final);
      setProgress(1);
    };
    // tween is derived from id/tier/losing, which never change for a mounted page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reduced]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: shake.get() }, { scale: pop.get() }],
  }));

  return (
    <Animated.View style={style}>
      {/* Screen readers get the final value, not every step. */}
      <Text
        accessibilityLabel={final}
        className={`text-center text-lead font-bold ${losing ? "" : "text-primary"}`}
        style={losing ? { color: downColor } : undefined}
      >
        {shown}
      </Text>
    </Animated.View>
  );
}

// One perk of `tier`. `losing`: the page tells what Free has instead (switching down). `active`: on screen now.
export function PerkPage({
  id,
  tier,
  photo,
  losing = false,
  active = true,
}: {
  id: Perk;
  tier: TierId;
  photo: UnsplashPhoto;
  losing?: boolean;
  active?: boolean;
}) {
  const { colors, ui } = useAppTheme();
  const perk = perks[id];
  const premium = perk.unlockedBy === "premium";
  return (
    <View className="flex-1 items-center gap-3 pt-3">
      <PagePhoto photo={photo} />
      <View
        className={`items-center justify-center rounded-full ${premium ? "bg-gold" : "bg-primary"}`}
        style={{ width: ui(72), height: ui(72) }}
      >
        <MaterialCommunityIcons
          {...decorativeA11y}
          name={perk.icon}
          size={ui(36)}
          color={premium ? colors.onGold : colors.onPrimary}
        />
      </View>
      <Text
        accessibilityRole="header"
        className="text-center text-title font-extrabold text-ink"
      >
        {perk.label}
      </Text>
      <PerkValue id={id} tier={tier} losing={losing} active={active} />
      <Text className="px-4 text-center text-button text-ink">
        {/* Counted perks say what the plan gives now; "Included" ones need no line. */}
        {losing && perk.values.free ? `Now: ${perk.values[tier]}. ` : ""}
        {perk.pitch}
      </Text>
    </View>
  );
}
