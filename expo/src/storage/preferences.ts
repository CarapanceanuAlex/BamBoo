import AsyncStorage from "@react-native-async-storage/async-storage";

import { defaultScale, isScaleValue } from "../scale";
import type { ThemeMode, UserPreferences } from "../types";

// Versioned key so a future shape change can migrate instead of crashing.
const STORAGE_KEY = "bamboo.preferences.v1";

const defaultPreferences: UserPreferences = {
  themeMode: "system",
  textScale: defaultScale,
  uiScale: defaultScale,
};

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "light" || value === "dark" || value === "system";
}

// Never throws: missing, corrupt or unreadable data falls back to defaults.
export async function loadPreferences(): Promise<UserPreferences> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultPreferences;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null)
      return defaultPreferences;
    const { themeMode, textScale, uiScale } = parsed as Record<string, unknown>;
    return {
      themeMode: isThemeMode(themeMode)
        ? themeMode
        : defaultPreferences.themeMode,
      textScale: isScaleValue(textScale) ? textScale : defaultScale,
      uiScale: isScaleValue(uiScale) ? uiScale : defaultScale,
    };
  } catch {
    return defaultPreferences;
  }
}

// Never throws: a failed write only loses persistence, not the in-memory setting.
export async function savePreferences(
  preferences: UserPreferences,
): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  } catch {
    // ignore
  }
}

// Separate from the preferences blob: it is a device flag, not a setting.
const ONBOARDING_KEY = "bamboo.onboardingSeen.v1";

// Never throws: an unreadable store counts as seen, so a broken device is not nagged on every launch.
export async function loadOnboardingSeen(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(ONBOARDING_KEY)) === "1";
  } catch {
    return true;
  }
}

export async function saveOnboardingSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(ONBOARDING_KEY, "1");
  } catch {
    // ignore
  }
}

// Phones ask for notification permission once, on the first signed-in launch.
const NOTIFICATIONS_ASKED_KEY = "bamboo.notificationsAsked.v1";

// Never throws: an unreadable store counts as asked, so a broken device is not prompted on every launch.
export async function loadNotificationsAsked(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(NOTIFICATIONS_ASKED_KEY)) === "1";
  } catch {
    return true;
  }
}

export async function saveNotificationsAsked(): Promise<void> {
  try {
    await AsyncStorage.setItem(NOTIFICATIONS_ASKED_KEY, "1");
  } catch {
    // ignore
  }
}
