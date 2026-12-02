import { Image, Text, useWindowDimensions, View } from "react-native";

import { useAppTheme } from "../theme";

// Shadows stay on style: no Tailwind class maps to these exact shadows.
const frameShadow = {
  shadowOpacity: 0.18,
  shadowRadius: 17,
  shadowOffset: { width: 0, height: 10 },
  elevation: 5,
} as const;

const sealShadow = {
  shadowOpacity: 0.18,
  shadowRadius: 3,
  shadowOffset: { width: 0, height: 2 },
  elevation: 2,
} as const;

// Spread on decorative wrappers so screen readers skip them.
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

// offsetTop: pass the distance from the shell's top edge when this backdrop sits inside a nested
// view, so the image lines up with the shell's own backdrop instead of showing a seam.
export function SumiBackdrop({ offsetTop }: { offsetTop?: number }) {
  const { isDark } = useAppTheme();
  const { height } = useWindowDimensions();
  return (
    <View
      pointerEvents="none"
      className={
        offsetTop === undefined ? "absolute inset-0" : "absolute inset-x-0"
      }
      style={offsetTop === undefined ? undefined : { top: -offsetTop, height }}
      {...decorativeA11y}
    >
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
      pointerEvents="none"
      className="absolute inset-x-0 top-0 z-[2] h-[44px]"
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
        pointerEvents="none"
        className="absolute inset-0 z-[3]"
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
        style={[frameShadow, { shadowColor: colors.shadow }]}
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
      pointerEvents="none"
      className="absolute inset-x-0 -top-4 h-6 flex-row overflow-hidden"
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
      style={[sealShadow, { shadowColor: colors.shadowDeep }]}
    >
      <Text className="text-[19px] font-extrabold text-card">{glyph}</Text>
    </View>
  );
}
