import { useAuth0, WebAuthError, WebAuthErrorCodes } from "react-native-auth0";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Platform } from "react-native";

import { loginMethod, type LoginMethod } from "../account";
import * as api from "../api";
import photos from "../data/photos.json";
import { DEMO_BAMBOO, DEMO_COINS } from "../shop";
import type { Photo, User, UserProfile } from "../types";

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
  // Returns a live API token, or undefined for the demo/mock account.
  getApiAccessToken: () => Promise<string | undefined>;
  saveProfile: (profile: UserProfile) => Promise<void>;
  // How the user signs in: the demo account, or Auth0 (password or a social provider). Null while signed out.
  login: ({ kind: "demo" } | LoginMethod) | null;
  updateEmail: (email: string) => Promise<void>;
  // Asks Auth0 to email a password reset link (password logins only; the demo account sends nothing).
  requestPasswordReset: () => Promise<void>;
};

// Must match the `scheme` in app.json and the react-native-auth0 plugin.
const customScheme = "bamboo";
// Only set when the colleague's API is registered in Auth0; then the access token is made for it.
const audience = process.env.EXPO_PUBLIC_AUTH0_AUDIENCE || undefined;
const authScope = "openid profile email offline_access";
// The Auth0 database connection that holds the passwords (the tenant default unless renamed).
const dbConnection =
  process.env.EXPO_PUBLIC_AUTH0_DB_CONNECTION ||
  "Username-Password-Authentication";

// Temporary: "Log in" skips Auth0 and opens this ready-made demo account (in memory; on phones a restart signs out).
// Web keeps the demo signed in for the tab (sessionStorage): Mollie's test checkout leaves the page and comes back
// with a reload, and the paywall or Shop must resume the payment instead of landing on the welcome screen.
const demoKey = "bamboo.demo";
const hasSessionStorage = () =>
  Platform.OS === "web" && typeof sessionStorage !== "undefined";
const readDemoFlag = () =>
  hasSessionStorage() && sessionStorage.getItem(demoKey) === "1";
const writeDemoFlag = (on: boolean) => {
  if (!hasSessionStorage()) return;
  if (on) sessionStorage.setItem(demoKey, "1");
  else sessionStorage.removeItem(demoKey);
};
// "Create account" still uses Auth0.
const demoSub = "demo|bamboo";
const demoProfile: UserProfile = {
  name: "Bao",
  age: 24,
  bio: "Demo account. Here for the bamboo.",
  // A mock panda's Unsplash photo; its credit travels with it.
  photos: [photos.p1[0] as Photo],
  interests: ["tea", "hiking", "books"],
  location: "Chengdu, China",
  coords: { lat: 30.66, lng: 104.06 },
};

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
    getApiCredentials,
    clearSession,
    clearCredentials,
    resetPassword,
  } = useAuth0();
  const [demo, setDemoState] = useState(readDemoFlag);
  const setDemo = useCallback((on: boolean) => {
    writeDemoFlag(on);
    setDemoState(on);
  }, []);
  const sub = demo ? demoSub : auth0User?.sub;
  const email = demo ? "demo@bamboo.app" : (auth0User?.email ?? "");
  const [reloadKey, setReloadKey] = useState(0);
  // The result of loading the profile for one sub (user is null when that failed).
  const [loaded, setLoaded] = useState<{
    sub: string;
    user: User | null;
  } | null>(null);
  // Signed out: forget the old result, or the same account logging back in looks ready before the api user is set.
  if (!sub && loaded) setLoaded(null);

  // Email may change without a new session; it must not clear the api user.
  useEffect(() => {
    if (sub) api.setApiUser(sub, email);
  }, [sub, email]);

  useEffect(() => {
    if (!sub) return;
    let cancelled = false;
    const loadMe = async () => {
      if (sub !== demoSub && api.backendApiConfigured()) {
        if (!audience) {
          throw new api.ApiError(
            "The Auth0 API audience is not configured.",
            503,
          );
        }
        const credentials = await getApiCredentials(audience, authScope);
        return api.verifyBackendSession(credentials.accessToken, sub);
      }
      return api.getMe();
    };
    loadMe()
      // The demo account starts with a finished profile, so it lands on Discover.
      .then((me) => {
        if (sub === demoSub) api.seedBamboo(DEMO_BAMBOO, DEMO_COINS);
        return sub === demoSub && !me.profile
          ? api.updateMyProfile(demoProfile)
          : me;
      })
      .then((me) => ({ sub, user: me }))
      .catch((error: unknown) => {
        console.warn("Could not load user data", error);
        return { sub, user: null };
      })
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [getApiCredentials, sub, reloadKey]);

  // Only a sub change (log out, other account) clears the api user.
  useEffect(() => () => api.setApiUser(null), [sub]);

  const retry = useCallback(() => {
    setLoaded(null);
    setReloadKey((key) => key + 1);
  }, []);

  const getApiAccessToken = useCallback(async () => {
    if (demo || !sub || !api.backendApiConfigured()) return undefined;
    if (!audience) {
      throw new api.ApiError("The Auth0 API audience is not configured.", 503);
    }
    return (await getApiCredentials(audience, authScope)).accessToken;
  }, [demo, sub, getApiCredentials]);

  const logIn = useCallback(
    async ({ signUp = false } = {}) => {
      if (!signUp) {
        setDemo(true);
        return true;
      }
      try {
        await authorize(
          {
            // offline_access enables silent token renewal.
            scope: authScope,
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
    [authorize, setDemo],
  );

  const logOut = useCallback(async () => {
    if (demo) {
      setDemo(false);
      return;
    }
    try {
      await clearSession({}, { customScheme });
    } catch (error) {
      if (isCancelled(error)) return;
      console.warn("Auth0 logout failed", error);
      throw new api.ApiError("Could not log out. Try again.");
    }
  }, [clearSession, demo, setDemo]);

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount(await getApiAccessToken());
    if (demo) {
      setDemo(false);
      return;
    }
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
  }, [clearSession, clearCredentials, demo, setDemo, getApiAccessToken]);

  const saveProfile = useCallback(
    async (profile: UserProfile) => {
      if (!sub) throw new api.ApiError("You are not logged in.", 401);
      const saved = loaded?.user?.profile?.photos ?? [];
      const accessToken = await getApiAccessToken();
      const uploaded: Photo[] = [];
      const photos: Photo[] = [];
      const cleanUploadedPhotos = async () => {
        if (!accessToken) return;
        await Promise.all(
          uploaded.map((photo) =>
            api.deletePhoto(photo.id, accessToken).catch((cleanupError) => {
              console.warn("Could not clean up uploaded photo", cleanupError);
            }),
          ),
        );
      };
      try {
        for (const photo of profile.photos) {
          if (saved.some((existing) => existing.id === photo.id)) {
            photos.push(photo);
            continue;
          }
          const result = await api.uploadPhoto(photo.url, accessToken);
          uploaded.push(result);
          photos.push(result);
        }
      } catch (error) {
        await cleanUploadedPhotos();
        throw error;
      }
      let user: User;
      try {
        user = await api.updateMyProfile({ ...profile, photos }, accessToken);
      } catch (error) {
        if (
          error instanceof api.ApiError &&
          error.status !== undefined &&
          (error.status < 500 || error.status === 502)
        ) {
          await cleanUploadedPhotos();
        }
        throw error;
      }
      setLoaded({ sub, user });
    },
    [getApiAccessToken, sub, loaded],
  );

  const updateEmail = useCallback(
    async (next: string) => {
      if (!sub) throw new api.ApiError("You are not logged in.", 401);
      const user = await api.updateEmail(next, await getApiAccessToken());
      setLoaded({ sub, user });
    },
    [sub, getApiAccessToken],
  );

  // Auth0's own address, not the profile email: an email change in the app only reaches Auth0 once the backend does it.
  const requestPasswordReset = useCallback(async () => {
    const to = email;
    if (!to || demo) return;
    try {
      await resetPassword({ email: to, connection: dbConnection });
    } catch (error) {
      console.warn("Password reset failed", error);
      throw new api.ApiError("Could not send the email. Try again.");
    }
  }, [email, demo, resetPassword]);

  const value = useMemo<SessionValue>(() => {
    const ready = sub !== undefined && loaded?.sub === sub;
    const user = ready ? loaded.user : null;
    return {
      status:
        isLoading && !demo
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
      getApiAccessToken,
      saveProfile,
      login: !sub ? null : demo ? { kind: "demo" as const } : loginMethod(sub),
      updateEmail,
      requestPasswordReset,
    };
  }, [
    isLoading,
    demo,
    sub,
    loaded,
    retry,
    logIn,
    logOut,
    deleteAccount,
    getApiAccessToken,
    saveProfile,
    updateEmail,
    requestPasswordReset,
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
  // Restoring a session after a reload (e.g. coming back from Mollie's checkout): the guarded routes stay so the
  // URL (`/paywall?payment=pending`) survives; the loading cover hides them until the session is known.
  const restoring = status === "loading";
  const destination = !signedIn
    ? ("login" as const)
    : ready
      ? ("/discover" as const)
      : ("/profile-setup" as const);
  return { signedIn, ready, restoring, destination };
}
