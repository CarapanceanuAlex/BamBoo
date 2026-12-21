import { useRouter, type Href } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, Platform } from "react-native";

import * as api from "../api";
import { getPandaById } from "../data";
import {
  canSeeWhoLiked,
  groupEarnings,
  notificationText,
  notificationUrl,
  previewOf,
  shouldNotify,
} from "../notifications";
import {
  loadNotificationsAsked,
  saveNotificationsAsked,
} from "../storage/preferences";
import {
  cancelSystemNotifications,
  getPushToken,
  getSystemPermission,
  listenForNotificationTaps,
  requestSystemPermission,
  scheduleSystemNotifications,
  setupSystemNotifications,
  showWebNotification,
  type SystemPermission,
} from "../systemNotifications";
import type { AppNotification, NotificationSettings, Panda } from "../types";
import { useMatches } from "./matches";
import { useEntry, useSession } from "./session";
import { useSettings } from "./settings";
import { useSubscription } from "./subscription";
import { useWallet } from "./wallet";

export type BannerItem = {
  key: string;
  kind: AppNotification["kind"];
  title: string;
  body: string;
  url: string;
  // Left out when the plan may not see who it is (a super-like on Free).
  panda?: Panda;
};

type NotificationsValue = {
  // The banner on screen; the rest wait their turn.
  banner: BannerItem | null;
  dismissBanner: (key: string) => void;
  // Dismisses it and opens its page.
  openBanner: (key: string) => void;
  permission: SystemPermission | null;
  requestPermission: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);

const POLL_MS = 15_000;
const SCHEDULE_AHEAD_MS = 2 * 60 * 60 * 1000;
const MAX_QUEUE = 5;
// A function, so TypeScript re-reads it after an await instead of keeping an earlier narrowing.
const appActive = () => AppState.currentState === "active";
const allOn: NotificationSettings = {
  newMatches: true,
  messages: true,
  superLikes: true,
  earnings: true,
};

// Turns events (the api feed, new chat messages) into a banner while the app is open, a browser notification while the tab is hidden, and
// scheduled local notifications while a phone app is in the background. Per user, like the other stores.
export function NotificationsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useSession();
  return (
    <NotificationsStore key={user?.id ?? "signed-out"}>
      {children}
    </NotificationsStore>
  );
}

function NotificationsStore({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { ready } = useEntry();
  const { getApiAccessToken } = useSession();
  const matchesStore = useMatches();
  const { wallet, refresh: refreshWallet } = useWallet();
  const settings = useSettings();
  const { tier } = useSubscription();
  const [queue, setQueue] = useState<BannerItem[]>([]);
  const [permission, setPermission] = useState<SystemPermission | null>(null);

  // Read at event time, so the long-lived callbacks below never see stale data.
  const latest = useRef({
    matchesStore,
    wallet,
    refreshWallet,
    tier,
    settings: settings.status === "ready" ? settings.notifications : allOn,
  });
  useEffect(() => {
    latest.current = {
      matchesStore,
      wallet,
      refreshWallet,
      tier,
      settings: settings.status === "ready" ? settings.notifications : allOn,
    };
  });

  const open = useCallback((url: string) => router.push(url as Href), [router]);

  const handleEvents = useCallback(
    (events: AppNotification[]) => {
      const l = latest.current;
      const now = new Date();
      const see = canSeeWhoLiked(l.tier, l.wallet?.likesUnlockedUntil, now);
      const allowed = groupEarnings(
        events.filter((e) =>
          shouldNotify(
            e,
            l.settings,
            l.matchesStore.getOpenChatId(),
            l.matchesStore.blockedPandaIds,
          ),
        ),
      );
      // "inactive" (a system prompt, Control Center) still shows the banner; only the background hides it.
      const hidden =
        Platform.OS === "web"
          ? document.visibilityState === "hidden"
          : AppState.currentState === "background";
      for (const n of allowed) {
        const found = n.pandaId ? getPandaById(n.pandaId) : undefined;
        // Free without a flute never learns who super-liked them: no name, no avatar, no icon.
        const panda = n.kind === "superLike" && !see ? undefined : found;
        const { title, body } = notificationText(n, found, see);
        const url = notificationUrl(n, see);
        if (!hidden) {
          setQueue((q) =>
            [
              ...q,
              {
                key: n.id,
                kind: n.kind,
                title,
                body,
                url,
                panda,
              },
            ].slice(-MAX_QUEUE),
          );
        } else if (Platform.OS === "web") {
          showWebNotification(title, body, panda?.photos[0]?.thumbUrl, () =>
            open(url),
          );
        }
      }
    },
    [open],
  );

  // Feed polling. The first read only sets the cursor: what happened before the app was open is not news.
  const cursor = useRef<string | undefined>(undefined);
  const baselined = useRef(false);
  const polling = useRef(false);
  // When scheduled system notifications started covering the time away: the poll on return skips banners for events
  // from then on (they were shown by the system), but still shows older ones nobody saw.
  const coveredSince = useRef<number | null>(null);
  const poll = useCallback(async () => {
    if (polling.current) return;
    polling.current = true;
    try {
      const events = await api.listNotifications(
        cursor.current,
        await getApiAccessToken(),
      );
      if (events.length) cursor.current = events[events.length - 1].id;
      const first = !baselined.current;
      baselined.current = true;
      const since = coveredSince.current;
      coveredSince.current = null;
      if (!events.length || first) return;
      if (events.some((e) => e.kind === "match"))
        latest.current.matchesStore.reload();
      if (events.some((e) => e.kind === "earnings")) {
        void latest.current.refreshWallet();
      }
      handleEvents(
        since === null
          ? events
          : events.filter((e) => new Date(e.createdAt).getTime() < since),
      );
    } catch {
      // Quiet: the next poll tries again.
    } finally {
      polling.current = false;
    }
  }, [handleEvents, getApiAccessToken]);

  // Phones, going to the background: the mock's predictable events become local notifications.
  const scheduleAhead = useCallback(async () => {
    if (Platform.OS === "web") return;
    const leftAt = Date.now();
    try {
      if ((await getSystemPermission()) !== "granted") return;
      const l = latest.current;
      const see = canSeeWhoLiked(
        l.tier,
        l.wallet?.likesUnlockedUntil,
        new Date(),
      );
      const accessToken = await getApiAccessToken();
      // The backend pushes what happens while away: the poll on return skips those banners.
      if (accessToken) {
        coveredSince.current = leftAt;
        return;
      }
      const upcoming = await api.upcomingNotifications(
        Date.now() + SCHEDULE_AHEAD_MS,
      );
      const items = upcoming
        .filter((e) =>
          shouldNotify(e, l.settings, null, l.matchesStore.blockedPandaIds),
        )
        .map((e) => ({
          ...notificationText(
            e,
            e.pandaId ? getPandaById(e.pandaId) : undefined,
            see,
          ),
          url: notificationUrl(e, see),
          at: new Date(e.createdAt).getTime(),
        }));
      // Back already: scheduling now would hide these behind the foreground handler, so leave them to the banners.
      if (appActive()) return;
      await scheduleSystemNotifications(items);
      if (appActive()) {
        void cancelSystemNotifications();
        return;
      }
      coveredSince.current = items.length > 0 ? leftAt : null;
    } catch {
      // Without them the app still shows a banner for these when it returns.
    }
  }, [getApiAccessToken]);

  const refreshPermission = useCallback(
    () => getSystemPermission().then(setPermission, () => {}),
    [],
  );

  useEffect(() => {
    if (!ready) return;
    void setupSystemNotifications();
    void refreshPermission();
    void poll();
    const timer = setInterval(() => {
      if (Platform.OS === "web" || AppState.currentState === "active") {
        void poll();
      }
    }, POLL_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void cancelSystemNotifications();
        void refreshPermission();
        void poll();
      } else if (state === "background") {
        void scheduleAhead();
      }
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, poll, scheduleAhead, refreshPermission]);

  // Phones ask once, on the first signed-in launch. The web asks only from a button (browsers want a click).
  useEffect(() => {
    if (!ready || Platform.OS === "web") return;
    let active = true;
    void loadNotificationsAsked().then(async (asked) => {
      if (asked || !active) return;
      await saveNotificationsAsked();
      await requestSystemPermission();
      if (active) void refreshPermission();
    });
    return () => {
      active = false;
    };
  }, [ready, refreshPermission]);

  // Backend accounts on phones: once permission is granted, hand the device's push token to the backend.
  useEffect(() => {
    if (!ready || permission !== "granted") return;
    void (async () => {
      try {
        const accessToken = await getApiAccessToken();
        if (!accessToken || Platform.OS === "web") return;
        const token = await getPushToken();
        if (token)
          await api.registerPushToken(
            token,
            Platform.OS === "ios" ? "ios" : "android",
            accessToken,
          );
      } catch {
        // Without it the app still shows banners while open; the next launch tries again.
      }
    })();
  }, [ready, permission, getApiAccessToken]);

  // A tap on a system notification (also the one that launched the app) opens its page.
  useEffect(() => {
    if (!ready) return;
    return listenForNotificationTaps(open);
  }, [ready, open]);

  // New panda messages: the newest panda message id per match. A changed id is news; a reload of the same history
  // (unread counts and times come back from the api) is not.
  const seen = useRef<Map<
    string,
    { id: string; at: string } | undefined
  > | null>(null);
  const { matches, getMessages } = matchesStore;
  useEffect(() => {
    const lastPanda = (matchId: string) =>
      getMessages(matchId)
        .filter((msg) => msg.sender !== "me")
        .at(-1);
    const before = seen.current;
    seen.current = new Map(
      matches.map((m) => {
        const last = lastPanda(m.id);
        return [m.id, last && { id: last.id, at: last.sentAt }];
      }),
    );
    if (!before) return;
    const events: AppNotification[] = [];
    for (const m of matches) {
      const last = lastPanda(m.id);
      const prev = before.get(m.id);
      // A match new to this map brings its history, not a new message; a reload that dropped a reply goes back, not forward.
      if (!last || !before.has(m.id) || prev?.id === last.id) continue;
      if (prev && last.sentAt <= prev.at) continue;
      events.push({
        id: `msg-${last.id}`,
        kind: "message",
        createdAt: last.sentAt,
        pandaId: m.pandaId,
        matchId: m.id,
        preview: previewOf(
          last.text,
          last.photos?.length ?? 0,
          last.gift,
          last.gif,
        ),
      });
    }
    if (events.length) handleEvents(events);
  }, [matches, getMessages, handleEvents]);

  const dismissBanner = useCallback(
    (key: string) => setQueue((q) => q.filter((b) => b.key !== key)),
    [],
  );
  const openBanner = useCallback(
    (key: string) => {
      const item = queue.find((b) => b.key === key);
      dismissBanner(key);
      if (item) open(item.url);
    },
    [queue, dismissBanner, open],
  );
  const requestPermission = useCallback(async () => {
    setPermission(await requestSystemPermission());
  }, []);

  const value = useMemo(
    () => ({
      banner: queue[0] ?? null,
      dismissBanner,
      openBanner,
      permission,
      requestPermission,
    }),
    [queue, dismissBanner, openBanner, permission, requestPermission],
  );
  return <NotificationsContext value={value}>{children}</NotificationsContext>;
}

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext);
  if (!value) {
    throw new Error(
      "useNotifications must be used inside NotificationsProvider",
    );
  }
  return value;
}
