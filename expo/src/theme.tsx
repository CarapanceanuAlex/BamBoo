import { rem, vars } from "nativewind";
import * as SplashScreen from "expo-splash-screen";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Appearance, Platform, useColorScheme, View } from "react-native";

import { loadPreferences, savePreferences } from "./storage/preferences";
import { BASE_REM, defaultScale, scaled, type ScaleValue } from "./scale";
import type { ThemeMode } from "./types";

// Keep the splash up until saved prefs load, so the first visible frame already uses the saved theme.
SplashScreen.preventAutoHideAsync().catch(() => {});

const subscribeNever = () => () => {};

type ThemeColors = {
  background: string;
  card: string;
  primary: string;
  primaryDark: string;
  onPrimary: string;
  secondary: string;
  accent: string;
  // Premium plan and its seal.
  gold: string;
  onGold: string;
  lucky: string;
  ink: string;
  muted: string;
  border: string;
  // Control borders (inputs, search bars): 3:1 against card and background.
  borderStrong: string;
  danger: string;
  cardOverlay: string;
  shadow: string;
  shadowDeep: string;
  lanternGlyph: string;
  // Red lacquer fill (Shop red envelope, ribbons, seals); text on it is lanternGlyph.
  lacquer: string;
  // Warm paper card tint (Shop cards); ink and muted text only, no gold text on it.
  paper: string;
};

const lightTheme: ThemeColors = {
  background: "#f8faf1",
  card: "#fffefb",
  primary: "#206438",
  primaryDark: "#194a2b",
  onPrimary: "#ffffff",
  secondary: "#dcecc5",
  accent: "#a88339",
  gold: "#946a08",
  onGold: "#ffffff",
  lucky: "#c4341b",
  ink: "#202620",
  muted: "#697267",
  border: "#c7d4b8",
  borderStrong: "#7f9071",
  danger: "#b23e32",
  cardOverlay: "rgba(255,254,251,0.97)",
  shadow: "#293b2b",
  shadowDeep: "#000000",
  lanternGlyph: "#fff4d4",
  lacquer: "#a82a16",
  paper: "#fff3d9",
};

const darkTheme: ThemeColors = {
  background: "#171d19",
  card: "#222a24",
  primary: "#8abf91",
  primaryDark: "#6ba575",
  onPrimary: "#171d19",
  secondary: "#303e33",
  accent: "#b99b60",
  gold: "#e0bd62",
  onGold: "#171d19",
  lucky: "#db725c",
  ink: "#e8eee7",
  muted: "#aab5aa",
  border: "#536354",
  borderStrong: "#72857a",
  danger: "#ed8578",
  cardOverlay: "rgba(34,42,36,0.97)",
  shadow: "#000000",
  shadowDeep: "#000000",
  lanternGlyph: "#fff4d4",
  lacquer: "#8a2a1c",
  paper: "#2b2a21",
};

type ThemeContextValue = {
  isDark: boolean;
  colors: ThemeColors;
  // CSS variables for the palette; re-apply inside portals (web Modal) that sit outside this provider.
  cssVars: ReturnType<typeof toCssVars>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  // Text size and UI size multipliers (src/scale.ts), saved on the device.
  textScale: ScaleValue;
  uiScale: ScaleValue;
  setTextScale: (scale: ScaleValue) => void;
  setUiScale: (scale: ScaleValue) => void;
  // Scales a layout number (icon, avatar, image size) by the UI size; Tailwind classes scale through rem already.
  ui: (px: number) => number;
};

// Exposes the palette as CSS variables so Tailwind classes (bg-primary, text-ink …) follow the theme,
// plus --text-scale, which the named font sizes in tailwind.config.js multiply.
function toCssVars(colors: ThemeColors, textScale: number) {
  return vars({
    ...Object.fromEntries(
      Object.entries(colors).map(([key, value]) => [
        `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
        value,
      ]),
    ),
    "--text-scale": textScale,
  });
}

// UI size = the root rem: every rem-based class (p-6, h-11, min-h-11 …) follows it. Native keeps rem at runtime
// (metro inlineRem is off); on web NativeWind writes it to the root font size.
function applyUiScale(scale: number) {
  rem.set(BASE_REM * scale);
}
applyUiScale(defaultScale);

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  const [textScale, setTextScaleState] = useState<ScaleValue>(defaultScale);
  const [uiScale, setUiScaleState] = useState<ScaleValue>(defaultScale);
  // Set once the user picks a mode, so a slow preferences load can't overwrite that choice.
  const userChose = useRef(false);
  // Hydration-safe "mounted": false in the web static pre-render and first hydration pass, true afterwards.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  // The other saved values, so saving one setting never overwrites the rest.
  const latest = useRef({ themeMode, textScale, uiScale });
  useEffect(() => {
    latest.current = { themeMode, textScale, uiScale };
  });

  useEffect(() => {
    let active = true;
    loadPreferences().then((prefs) => {
      if (!active) return;
      if (!userChose.current) {
        setThemeModeState(prefs.themeMode);
        setTextScaleState(prefs.textScale);
        setUiScaleState(prefs.uiScale);
        // Before the splash hides, so the first visible frame is already at the saved size.
        applyUiScale(prefs.uiScale);
      }
      SplashScreen.hideAsync().catch(() => {});
    });
    return () => {
      active = false;
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    userChose.current = true;
    setThemeModeState(mode);
    void savePreferences({ ...latest.current, themeMode: mode });
  }, []);

  const setTextScale = useCallback((scale: ScaleValue) => {
    userChose.current = true;
    setTextScaleState(scale);
    void savePreferences({ ...latest.current, textScale: scale });
  }, []);

  const setUiScale = useCallback((scale: ScaleValue) => {
    userChose.current = true;
    setUiScaleState(scale);
    applyUiScale(scale);
    void savePreferences({ ...latest.current, uiScale: scale });
  }, []);

  // Tell native UI (keyboard, Switch, Modal) about an explicit choice; "unspecified" follows the phone again.
  useEffect(() => {
    if (Platform.OS === "web") return;
    Appearance.setColorScheme(
      themeMode === "system" ? "unspecified" : themeMode,
    );
  }, [themeMode]);

  const isDark =
    mounted &&
    (themeMode === "system" ? systemScheme === "dark" : themeMode === "dark");

  const cssVars = useMemo(
    () => toCssVars(isDark ? darkTheme : lightTheme, textScale),
    [isDark, textScale],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDark,
      colors: isDark ? darkTheme : lightTheme,
      cssVars,
      themeMode,
      setThemeMode,
      textScale,
      uiScale,
      setTextScale,
      setUiScale,
      ui: (px: number) => scaled(px, uiScale),
    }),
    [
      isDark,
      cssVars,
      themeMode,
      setThemeMode,
      textScale,
      uiScale,
      setTextScale,
      setUiScale,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View className="flex-1" style={cssVars}>
        {children}
      </View>
    </ThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useAppTheme must be used within a ThemeProvider");
  }
  return context;
}

// A `boxShadow` value; theme colors are 6-digit hex, so the opacity is appended as a hex alpha.
export function shadowStyle(
  color: string,
  { y, blur, opacity }: { y: number; blur: number; opacity: number },
) {
  const alpha = Math.round(opacity * 255)
    .toString(16)
    .padStart(2, "0");
  return `0px ${y}px ${blur}px ${color}${alpha}`;
}
