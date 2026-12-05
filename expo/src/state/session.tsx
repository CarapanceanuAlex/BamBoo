import { useAuth0, WebAuthError, WebAuthErrorCodes } from "react-native-auth0";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import * as api from "../api";
import type { User, UserProfile } from "../types";

type SessionStatus = "loading" | "signedOut" | "signedIn" | "error";

type SessionValue = {
  // "loading" while Auth0 restores the session and our profile loads; "error" when that profile load failed.
  status: SessionStatus;
  // Loads the profile again after an "error".
  retry: () => void;
  user: User | null;
  // Opens Auth0 Universal Login, on the sign-up tab with `signUp`. Resolves false when the user cancelled.
  logIn: (options?: { signUp?: boolean }) => Promise<boolean>;
  logOut: () => Promise<void>;
  // Wipes the user's data through the API, then logs out.
  deleteAccount: () => Promise<void>;
  saveProfile: (profile: UserProfile) => Promise<void>;
};

// Must match the `scheme` in app.json and the react-native-auth0 plugin.
const customScheme = "bamboo";
// Only set when the colleague's API is registered in Auth0; then the access token is made for it.
const audience = process.env.EXPO_PUBLIC_AUTH0_AUDIENCE || undefined;

const SessionContext = createContext<SessionValue | null>(null);

const isCancelled = (error: unknown) =>
  error instanceof WebAuthError &&
  error.type === WebAuthErrorCodes.USER_CANCELLED;

// Auth0 owns who the user is; the profile comes from src/api, identified by the Auth0 `sub`.
export function SessionProvider({ children }: { children: React.ReactNode }) {
  const {
    user: auth0User,
    isLoading,
    authorize,
    clearSession,
    clearCredentials,
  } = useAuth0();
  const sub = auth0User?.sub;
  const email = auth0User?.email ?? "";
  const [reloadKey, setReloadKey] = useState(0);
  // The result of loading the profile for one sub (user is null when that failed).
  const [loaded, setLoaded] = useState<{
    sub: string;
    user: User | null;
  } | null>(null);

  // Email may change without a new session; it must not clear the api user.
  useEffect(() => {
    if (sub) api.setApiUser(sub, email);
  }, [sub, email]);

  useEffect(() => {
    if (!sub) return;
    let cancelled = false;
    api
      .getMe()
      .then((me) => ({ sub, user: me }))
      .catch(() => ({ sub, user: null }))
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [sub, reloadKey]);

  // Only a sub change (log out, other account) clears the api user.
  useEffect(() => () => api.setApiUser(null), [sub]);

  const retry = useCallback(() => {
    setLoaded(null);
    setReloadKey((key) => key + 1);
  }, []);

  const logIn = useCallback(
    async ({ signUp = false } = {}) => {
      try {
        await authorize(
          {
            // offline_access gives a refresh token, so getCredentials() renews silently.
            scope: "openid profile email offline_access",
            ...(audience ? { audience } : {}),
            // Universal Login opens on the sign-up tab.
            ...(signUp
              ? { additionalParameters: { screen_hint: "signup" } }
              : {}),
          },
          { customScheme },
        );
      } catch (error) {
        if (isCancelled(error)) return false;
        console.warn("Auth0 login failed", error);
        throw new api.ApiError("Could not log in. Try again.");
      }
      return true;
    },
    [authorize],
  );

  const logOut = useCallback(async () => {
    try {
      await clearSession({}, { customScheme });
    } catch (error) {
      if (isCancelled(error)) return;
      console.warn("Auth0 logout failed", error);
      throw new api.ApiError("Could not log out. Try again.");
    }
  }, [clearSession]);

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount();
    // The account is gone, so the local session must end even if the Auth0 browser logout fails or is cancelled.
    try {
      await clearSession({}, { customScheme });
    } catch (error) {
      await clearCredentials().catch(() => {});
      if (!isCancelled(error)) {
        console.warn("Auth0 logout failed", error);
        throw new api.ApiError(
          "Your account was deleted, but signing out of Auth0 failed.",
        );
      }
    }
  }, [clearSession, clearCredentials]);

  const saveProfile = useCallback(
    async (profile: UserProfile) => {
      if (!sub) throw new api.ApiError("You are not logged in.", 401);
      const saved = loaded?.user?.profile?.photos ?? [];
      // Photos only change on the server now: new ones upload, the profile is saved, then removed ones are deleted.
      const photos = await Promise.all(
        profile.photos.map((photo) =>
          saved.some((s) => s.id === photo.id)
            ? photo
            : api.uploadPhoto(photo.url),
        ),
      );
      const user = await api.updateMyProfile({ ...profile, photos });
      setLoaded({ sub, user });
      // Saving first keeps at least one photo stored at every step; a failed cleanup does not undo the save.
      await Promise.all(
        saved
          .filter((s) => !photos.some((p) => p.id === s.id))
          .map((s) => api.deletePhoto(s.id).catch(() => {})),
      );
    },
    [sub, loaded],
  );

  const value = useMemo<SessionValue>(() => {
    const ready = sub !== undefined && loaded?.sub === sub;
    const user = ready ? loaded.user : null;
    return {
      status: isLoading
        ? "loading"
        : !sub
          ? "signedOut"
          : !ready
            ? "loading"
            : user
              ? "signedIn"
              : "error",
      retry,
      user,
      logIn,
      logOut,
      deleteAccount,
      saveProfile,
    };
  }, [
    isLoading,
    sub,
    loaded,
    retry,
    logIn,
    logOut,
    deleteAccount,
    saveProfile,
  ]);

  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

// The one place that decides where a user belongs: login, profile setup, or the app.
export function useEntry() {
  const { status, user } = useSession();
  const signedIn = status === "signedIn";
  const ready = signedIn && Boolean(user?.profile);
  const destination = !signedIn
    ? ("login" as const)
    : ready
      ? ("/discover" as const)
      : ("/profile-setup" as const);
  return { signedIn, ready, destination };
}
