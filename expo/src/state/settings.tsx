import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import * as api from "../api";
import type {
  DiscoveryPreferences,
  NotificationSettings,
  PrivacySettings,
} from "../types";
import { useSession } from "./session";

type Loaded = {
  preferences: DiscoveryPreferences;
  privacy: PrivacySettings;
  notifications: NotificationSettings;
};

export type ReadySettings = Loaded & {
  status: "ready";
  reload: () => void;
  // Each update merges the changed fields into the latest settings and shows at once. If the API fails, only those fields roll back and the promise rejects so the screen can show the error. A newer update to the same group supersedes an older one.
  updatePreferences: (patch: Partial<DiscoveryPreferences>) => Promise<void>;
  updatePrivacy: (patch: Partial<PrivacySettings>) => Promise<void>;
  updateNotifications: (patch: Partial<NotificationSettings>) => Promise<void>;
};

// Preferences are the one copy of the discovery filters: Discover's filter sheet and the Discovery preferences screen both use them.
type SettingsValue =
  { status: "loading" | "error"; reload: () => void } | ReadySettings;

const SettingsContext = createContext<SettingsValue | null>(null);

// Client cache of the user's saved settings.
export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const { user, getApiAccessToken } = useSession();
  // The key remounts the store, so one user's settings never show for the next.
  return (
    <SettingsStore
      key={user?.id ?? "signed-out"}
      userId={user?.id}
      getApiAccessToken={getApiAccessToken}
    >
      {children}
    </SettingsStore>
  );
}

function SettingsStore({
  userId,
  getApiAccessToken,
  children,
}: {
  userId: string | undefined;
  getApiAccessToken: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Mirrors state synchronously, so back-to-back updates merge into each other.
  const loadedRef = useRef<Loaded | null>(null);
  const commit = useCallback((next: Loaded | null) => {
    loadedRef.current = next;
    setLoaded(next);
  }, []);
  // Latest request id per group; older responses are ignored.
  const seqRef = useRef({ preferences: 0, privacy: 0, notifications: 0 });
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    Promise.all([
      getApiAccessToken().then(api.getPreferences),
      getApiAccessToken().then(api.getPrivacy),
      getApiAccessToken().then(api.getNotificationSettings),
    ])
      .then(([preferences, privacy, notifications]) => {
        if (!cancelled) commit({ preferences, privacy, notifications });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      commit(null);
      setFailed(false);
    };
  }, [userId, reloadKey, commit, getApiAccessToken]);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  const update = async <K extends keyof Loaded>(
    key: K,
    patch: Partial<Loaded[K]>,
    send: (value: Loaded[K]) => Promise<unknown>,
  ) => {
    const current = loadedRef.current;
    if (!current) return;
    const before = current[key];
    const next = { ...before, ...patch };
    const id = ++seqRef.current[key];
    commit({ ...current, [key]: next });
    try {
      await send(next);
    } catch (error) {
      // A newer update already carries the state forward.
      if (seqRef.current[key] !== id) return;
      const latest = loadedRef.current;
      if (latest) {
        const restored = Object.fromEntries(
          Object.keys(patch).map((field) => [
            field,
            before[field as keyof typeof before],
          ]),
        );
        commit({ ...latest, [key]: { ...latest[key], ...restored } });
      }
      throw error;
    }
  };

  const value: SettingsValue = loaded
    ? {
        status: "ready",
        reload,
        ...loaded,
        updatePreferences: (patch) =>
          update("preferences", patch, async (value) =>
            api.updatePreferences(value, await getApiAccessToken()),
          ),
        updatePrivacy: (patch) =>
          update("privacy", patch, async (value) =>
            api.updatePrivacy(value, await getApiAccessToken()),
          ),
        updateNotifications: (patch) =>
          update("notifications", patch, async (value) =>
            api.updateNotificationSettings(value, await getApiAccessToken()),
          ),
      }
    : { status: failed ? "error" : "loading", reload };

  return <SettingsContext value={value}>{children}</SettingsContext>;
}

export function useSettings(): SettingsValue {
  const value = useContext(SettingsContext);
  if (!value)
    throw new Error("useSettings must be used inside SettingsProvider");
  return value;
}
