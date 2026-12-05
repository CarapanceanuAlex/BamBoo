import { vars } from "nativewind";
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
  lucky: string;
  ink: string;
  muted: string;
  border: string;
  danger: string;
  cardOverlay: string;
  shadow: string;
  shadowDeep: string;
  lanternGlyph: string;
};

const lightTheme: ThemeColors = {
  background: "#f8faf1",
  card: "#fffefb",
  primary: "#206438",
  primaryDark: "#194a2b",
  onPrimary: "#ffffff",
  secondary: "#dcecc5",
  accent: "#c7a359",
  lucky: "#c4341b",
  ink: "#202620",
  muted: "#697267",
  border: "#c7d4b8",
  danger: "#b23e32",
  cardOverlay: "rgba(255,254,251,0.97)",
  shadow: "#293b2b",
  shadowDeep: "#000000",
  lanternGlyph: "#fff4d4",
};

const darkTheme: ThemeColors = {
  background: "#171d19",
  card: "#222a24",
  primary: "#8abf91",
  primaryDark: "#6ba575",
  onPrimary: "#171d19",
  secondary: "#303e33",
  accent: "#b99b60",
  lucky: "#db725c",
  ink: "#e8eee7",
  muted: "#aab5aa",
  border: "#536354",
  danger: "#ed8578",
  cardOverlay: "rgba(34,42,36,0.97)",
  shadow: "#000000",
  shadowDeep: "#000000",
  lanternGlyph: "#fff4d4",
};

type ThemeContextValue = {
  isDark: boolean;
  colors: ThemeColors;
  // CSS variables for the palette; re-apply inside portals (web Modal) that sit outside this provider.
  cssVars: ReturnType<typeof toCssVars>;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
};

// Exposes the palette as CSS variables so Tailwind classes (bg-primary, text-ink …) follow the theme.
function toCssVars(colors: ThemeColors) {
  return vars(
    Object.fromEntries(
      Object.entries(colors).map(([key, value]) => [
        `--color-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`,
        value,
      ]),
    ),
  );
}

const lightVars = toCssVars(lightTheme);
const darkVars = toCssVars(darkTheme);

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [themeMode, setThemeModeState] = useState<ThemeMode>("system");
  // Set once the user picks a mode, so a slow preferences load can't overwrite that choice.
  const userChose = useRef(false);
  // Hydration-safe "mounted": false in the web static pre-render and first hydration pass, true afterwards.
  const mounted = useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );

  useEffect(() => {
    let active = true;
    loadPreferences().then((prefs) => {
      if (!active) return;
      if (!userChose.current) setThemeModeState(prefs.themeMode);
      SplashScreen.hideAsync().catch(() => {});
    });
    return () => {
      active = false;
    };
  }, []);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    userChose.current = true;
    setThemeModeState(mode);
    void savePreferences({ themeMode: mode });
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

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDark,
      colors: isDark ? darkTheme : lightTheme,
      cssVars: isDark ? darkVars : lightVars,
      themeMode,
      setThemeMode,
    }),
    [isDark, themeMode, setThemeMode],
  );

  return (
    <ThemeContext.Provider value={value}>
      <View className="flex-1" style={isDark ? darkVars : lightVars}>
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
