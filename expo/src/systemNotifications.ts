// OS-level notifications: the browser's Notification on the web, expo-notifications on phones (local ones for the mock,
// an Expo push token for the backend). Everything here is a no-op where it does not apply, so callers need no platform checks.
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export type SystemPermission =
  "granted" | "denied" | "undetermined" | "unsupported";

const isWeb = Platform.OS === "web";
const webSupported = () => isWeb && typeof Notification !== "undefined";

const CHANNEL_ID = "default";

// Foreground notifications are not shown by the system: the in-app banner does that. Android also needs a channel.
export async function setupSystemNotifications() {
  if (isWeb) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "BamBoo",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
}

export async function getSystemPermission(): Promise<SystemPermission> {
  if (isWeb) {
    if (!webSupported()) return "unsupported";
    return Notification.permission === "granted"
      ? "granted"
      : Notification.permission === "denied"
        ? "denied"
        : "undetermined";
  }
  const result = await Notifications.getPermissionsAsync();
  if (result.granted) return "granted";
  // Denied for good (the OS will not prompt again): only the system settings can change it.
  return result.status === "denied" && !result.canAskAgain
    ? "denied"
    : "undetermined";
}

// Web: only call from a click (browsers want a user gesture).
export async function requestSystemPermission(): Promise<SystemPermission> {
  if (isWeb) {
    if (webSupported()) await Notification.requestPermission();
  } else {
    await Notifications.requestPermissionsAsync();
  }
  return getSystemPermission();
}

// Web: shown while the tab is hidden; a click brings the window back and opens `url`.
export function showWebNotification(
  title: string,
  body: string,
  icon: string | undefined,
  onClick: () => void,
) {
  if (!webSupported() || Notification.permission !== "granted") return;
  let shown: Notification;
  try {
    shown = new Notification(title, { body, icon });
  } catch {
    // Android Chrome has Notification but only allows it through a service worker.
    return;
  }
  shown.onclick = () => {
    window.focus();
    shown.close();
    onClick();
  };
}

export type ScheduledItem = {
  title: string;
  body: string;
  url: string;
  at: number;
};

// Phones: the events the mock already knows about, as date-triggered local notifications.
export async function scheduleSystemNotifications(items: ScheduledItem[]) {
  if (isWeb) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const { title, body, url, at } of items) {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { url } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(at),
        channelId: CHANNEL_ID,
      },
    });
  }
}

// Phones with permission: this device's Expo push token. Undefined on the web, without permission, or without an EAS
// project id (`extra.eas.projectId` in app.json, set by `eas init`), which Expo push needs.
export async function getPushToken(): Promise<string | undefined> {
  if (isWeb || (await getSystemPermission()) !== "granted") return undefined;
  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ??
    Constants.easConfig?.projectId;
  if (!projectId) return undefined;
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

export async function cancelSystemNotifications() {
  if (isWeb) return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}

const TAP_FRESH_MS = 60_000;

// A response already handled, so the listener and the cold-start check never open the same tap twice.
let lastHandledId: string | null = null;

// Phones: calls `onUrl` for a tap on a system notification, including the one that launched the app.
export function listenForNotificationTaps(onUrl: (url: string) => void) {
  if (isWeb) return () => {};
  const handle = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    // A cold-start tap waits for sign-in; one from long ago (the demo signs out on restart) is stale.
    if (Date.now() - response.notification.date > TAP_FRESH_MS) return;
    const id = response.notification.request.identifier;
    if (id === lastHandledId) return;
    lastHandledId = id;
    const url = response.notification.request.content.data?.url;
    if (typeof url === "string") onUrl(url);
  };
  const subscription =
    Notifications.addNotificationResponseReceivedListener(handle);
  handle(Notifications.getLastNotificationResponse());
  return () => subscription.remove();
}
