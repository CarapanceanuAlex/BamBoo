import { useAuth0, WebAuthError, WebAuthErrorCodes } from "react-native-auth0";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { loginMethod, type LoginMethod } from "../account";
import * as api from "../api";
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
  // A live API token for the backend; throws when the backend or Auth0 audience is not configured.
  getApiAccessToken: () => Promise<string>;
  saveProfile: (profile: UserProfile) => Promise<void>;
  // How the user signs in: a password or a social provider. Null while signed out.
  login: LoginMethod | null;
  updateEmail: (email: string) => Promise<void>;
  // Asks Auth0 to email a password reset link (password logins only).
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
    clearAll,
    resetPassword,
  } = useAuth0();
  const sub = auth0User?.sub;
  const [reloadKey, setReloadKey] = useState(0);
  // The result of loading the profile for one sub (user is null when that failed).
  const [loaded, setLoaded] = useState<{
    sub: string;
    user: User | null;
  } | null>(null);
  // Signed out: forget the old result, or the same account logging back in looks ready before the api user is set.
  if (!sub && loaded) setLoaded(null);

  useEffect(() => {
    if (sub) api.setApiUser(sub);
  }, [sub]);

  const getApiAccessToken = useCallback(async () => {
    if (!api.backendApiConfigured()) {
      throw new api.ApiError("The backend URL is not configured.", 503);
    }
    if (!audience) {
      throw new api.ApiError("The Auth0 API audience is not configured.", 503);
    }
    return (await getApiCredentials(audience, authScope)).accessToken;
  }, [getApiCredentials]);

  useEffect(() => {
    if (!sub) return;
    let cancelled = false;
    getApiAccessToken()
      .then((token) => api.verifyBackendSession(token, sub))
      .then((me) => ({ sub, user: me }))
      .catch((error: unknown) => {
        console.warn("Could not load user data", error);
        // A saved login that can no longer get an API token (no refresh token, expired session): sign in again.
        if (
          /missing_refresh_token|login_required|invalid_grant/.test(
            String(error),
          )
        ) {
          clearAll().catch(() => {});
        }
        return { sub, user: null };
      })
      .then((result) => {
        if (!cancelled) setLoaded(result);
      });
    return () => {
      cancelled = true;
    };
  }, [getApiAccessToken, clearAll, sub, reloadKey]);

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
    await api.deleteAccount(await getApiAccessToken());
    // The account is gone, so the stored login goes first: an app closed in the Auth0 browser must not come back
    // signed in. With the API tokens too, so a new sign-up with the same login never uses an old one.
    await clearAll().catch((error) =>
      console.warn("Could not drop the stored login", error),
    );
    try {
      await clearSession({}, { customScheme });
    } catch (error) {
      if (!isCancelled(error)) console.warn("Auth0 logout failed", error);
    }
  }, [clearSession, clearAll, getApiAccessToken]);

  const saveProfile = useCallback(
    async (profile: UserProfile) => {
      if (!sub) throw new api.ApiError("You are not logged in.", 401);
      const saved = loaded?.user?.profile?.photos ?? [];
      const accessToken = await getApiAccessToken();
      const uploaded: Photo[] = [];
      const photos: Photo[] = [];
      const cleanUploadedPhotos = async () => {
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

  // The backend's address: it changes Auth0 and our data together, while the stored login keeps the old one until renewed.
  const email = loaded?.user?.email ?? "";
  const requestPasswordReset = useCallback(async () => {
    const to = email;
    if (!to) return;
    try {
      await resetPassword({ email: to, connection: dbConnection });
    } catch (error) {
      console.warn("Password reset failed", error);
      throw new api.ApiError("Could not send the email. Try again.");
    }
  }, [email, resetPassword]);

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
      getApiAccessToken,
      saveProfile,
      login: sub ? loginMethod(sub) : null,
      updateEmail,
      requestPasswordReset,
    };
  }, [
    isLoading,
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
