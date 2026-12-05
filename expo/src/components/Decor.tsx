import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Image, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { shadowStyle, useAppTheme } from "../theme";
import type { TierId } from "../types";

// Shadows stay on style: no Tailwind class maps to these exact shadows.
const frameShadow = { y: 10, blur: 17, opacity: 0.18 };
const sealShadow = { y: 2, blur: 3, opacity: 0.18 };

// Spread on decorative wrappers so screen readers skip them.
const currencyImages = {
  bamboo: require("../../../assets/bamboo-currency.png"),
  coin: require("../../../assets/coin-currency.png"),
  lantern: require("../../../assets/lantern.png"),
  flute: require("../../../assets/flute.png"),
};

export type CurrencyKind = keyof typeof currencyImages;

// The Shop's currency art: the bamboo bundle is the currency itself, the panda coin is bought with (test) money, and the lantern and flute are bought with coins.
export function CurrencyIcon({
  kind,
  size,
}: {
  kind: CurrencyKind;
  size: number;
}) {
  return (
    <Image
      {...decorativeA11y}
      source={currencyImages[kind]}
      style={{ width: size, height: size }}
    />
  );
}

export const decorativeA11y = {
  accessible: false,
  importantForAccessibility: "no-hide-descendants",
  accessibilityElementsHidden: true,
} as const;

// Image sizes stay on style: NativeWind className sizes were ignored on <Image> in Expo Go, showing images at full file size.
const fill = { width: "100%", height: "100%" } as const;

// A pre-inverted image instead of a CSS invert filter, which iOS ignores.
const sumiLight = require("../../../assets/sumi-backdrop.png");
const sumiDark = require("../../../assets/sumi-backdrop-dark.png");

// Fills its parent; scenes and the shell all start at the screen top, so their backdrops line up.
export function SumiBackdrop() {
  const { isDark } = useAppTheme();
  return (
    <View className="pointer-events-none absolute inset-0" {...decorativeA11y}>
      <Image
        source={isDark ? sumiDark : sumiLight}
        resizeMode="cover"
        className="opacity-40"
        style={fill}
      />
    </View>
  );
}

export function BambooCanopy() {
  return (
    <View
      className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-[44px]"
      {...decorativeA11y}
    >
      <Image
        source={require("../../../assets/bamboo-corner.png")}
        resizeMode="contain"
        className="absolute left-0 top-0"
        style={{ width: 76, height: 76 }}
      />
      <Image
        source={require("../../../assets/bamboo-corner.png")}
        resizeMode="contain"
        className="absolute right-0 top-0 scale-x-[-1]"
        style={{ width: 76, height: 76 }}
      />
    </View>
  );
}

export function BambooFrame({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { colors } = useAppTheme();
  return (
    // A passed className replaces the default margins rather than merging, so callers set their own.
    <View className={`relative ${className ?? "mx-[10px] my-6"}`}>
      <View
        className="pointer-events-none absolute inset-0 z-[3]"
        {...decorativeA11y}
      >
        <View className="absolute -left-1 -right-1 -top-[23px] z-[3] h-[38px] flex-row overflow-hidden">
          {Array.from({ length: 8 }, (_, index) => (
            <Image
              key={index}
              source={require("../../../assets/bamboo-border.png")}
              style={{ width: 76, height: 38 }}
            />
          ))}
        </View>
        <View className="absolute -bottom-[23px] -left-1 -right-1 z-[3] h-[38px] scale-y-[-1] flex-row overflow-hidden">
          {Array.from({ length: 8 }, (_, index) => (
            <Image
              key={index}
              source={require("../../../assets/bamboo-border.png")}
              style={{ width: 76, height: 38 }}
            />
          ))}
        </View>
        <View className="absolute -bottom-1 -left-[23px] -top-1 z-[3] w-[38px] flex-col overflow-hidden">
          {Array.from({ length: 16 }, (_, index) => (
            <Image
              key={index}
              source={require("../../../assets/bamboo-border-v.png")}
              style={{ width: 38, height: 76 }}
            />
          ))}
        </View>
        <View className="absolute -bottom-1 -right-[23px] -top-1 z-[3] w-[38px] scale-x-[-1] flex-col overflow-hidden">
          {Array.from({ length: 16 }, (_, index) => (
            <Image
              key={index}
              source={require("../../../assets/bamboo-border-v.png")}
              style={{ width: 38, height: 76 }}
            />
          ))}
        </View>
      </View>
      <View
        className="rounded-[11px] border border-accent bg-card p-[3px]"
        style={{ boxShadow: shadowStyle(colors.shadow, frameShadow) }}
      >
        <View className="overflow-hidden rounded-[7px] border-2 border-primary bg-card">
          {children}
        </View>
      </View>
    </View>
  );
}

export function BambooTabStripe() {
  return (
    <View
      className="pointer-events-none absolute inset-x-0 -top-4 h-6 flex-row overflow-hidden"
      {...decorativeA11y}
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Image
          key={index}
          source={require("../../../assets/bamboo-border-tight.png")}
          style={{ width: 133, height: 24 }}
        />
      ))}
    </View>
  );
}

export function InkSeal({ glyph }: { glyph: string }) {
  const { colors } = useAppTheme();
  return (
    <View
      {...decorativeA11y}
      className="h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-ink bg-ink"
      style={{ boxShadow: shadowStyle(colors.shadowDeep, sealShadow) }}
    >
      <Text className="text-seal-glyph font-extrabold text-card">{glyph}</Text>
    </View>
  );
}

const badgeSizes = { sm: 18, md: 22, lg: 96 } as const;

// Seal of a paid member next to their name: gold star for Premium, bamboo-green leaf for Bamboo+; Free shows nothing.
export function TierBadge({
  tier,
  size = "md",
}: {
  tier?: TierId;
  size?: keyof typeof badgeSizes;
}) {
  const { colors } = useAppTheme();
  if (!tier || tier === "free") return null;
  const px = badgeSizes[size];
  const premium = tier === "premium";
  return (
    <View
      accessible
      accessibilityLabel={premium ? "Premium member" : "Bamboo+ member"}
      className={`shrink-0 items-center justify-center rounded-full ${premium ? "bg-gold" : "bg-primary"} ${size === "lg" ? "border-4 border-ink" : ""}`}
      style={{
        width: px,
        height: px,
        ...(size === "lg" && {
          boxShadow: shadowStyle(colors.shadowDeep, frameShadow),
        }),
      }}
    >
      <MaterialCommunityIcons
        name={premium ? "star-four-points" : "leaf"}
        size={px * 0.6}
        color={premium ? colors.onGold : colors.onPrimary}
      />
    </View>
  );
}

// Space between the status bar and every screen's content (the faded part of the top strip).
export const shellTopSpacer = 42;

const fadeStrip = 2;
const fadeCount = shellTopSpacer / fadeStrip;
// Ease-out from opaque to clear, so no band shows (no gradient library; strips work on every platform).
const fadeOpacities = Array.from({ length: fadeCount }, (_, i) => {
  const t = (i + 0.5) / fadeCount;
  return (1 - t) ** 2;
});

// The scene's top strip: solid background over the safe area (status bar stays readable), then a fade to clear
// over the spacer. Scrolling pages run under it (`useScrollUnderTop`), so content fades out instead of being cut.
export function TopFade() {
  const top = useSafeAreaInsets().top;
  return (
    <View
      {...decorativeA11y}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        pointerEvents: "none",
      }}
    >
      <View className="bg-background" style={{ height: top }} />
      {fadeOpacities.map((opacity, i) => (
        <View
          key={i}
          className="bg-background"
          style={{ height: fadeStrip, opacity }}
        />
      ))}
    </View>
  );
}
