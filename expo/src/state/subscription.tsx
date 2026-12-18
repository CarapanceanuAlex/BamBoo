import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import * as api from "../api";
import { currentUsage, nextMidnight, remaining, swipeLimit } from "../tiers";
import type {
  Perk,
  Subscription,
  SwipeDirection,
  TierId,
  UsageKind,
} from "../types";
import { useSession } from "./session";
import { useWallet } from "./wallet";

type SubscriptionValue = {
  status: "loading" | "ready" | "error";
  reload: () => void;
  subscription: Subscription | null;
  // Free until loaded, so nothing paid shows by mistake.
  tier: TierId;
  // Quiet re-read after a limited action (like, super-like, undo); never rejects, failures are only logged.
  refresh: () => Promise<void>;
  // Remaining uses today plus bought extras; null = unlimited (or not loaded yet, when the server decides).
  left: (kind: UsageKind) => number | null;
  // The limit this swipe would hit right now, or null; the server still has the last word.
  blockedPerk: (direction: SwipeDirection) => Perk | null;
  // Applies a plan after a paid test payment (or Cancel back to Free); the mock stands in for the backend.
  changeTier: (tier: TierId) => Promise<void>;
  startBoost: () => Promise<void>;
  // Uses a lantern: a 30-minute boost on any plan (extends a running one).
  lightLantern: () => Promise<void>;
};

const SubscriptionContext = createContext<SubscriptionValue | null>(null);

// Client cache of GET /me/subscription, per user.
export function SubscriptionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, getApiAccessToken } = useSession();
  // The key remounts the store, so one user's plan never shows for the next.
  return (
    <SubscriptionStore
      key={user?.id ?? "signed-out"}
      userId={user?.id}
      getApiAccessToken={getApiAccessToken}
    >
      {children}
    </SubscriptionStore>
  );
}

function SubscriptionStore({
  userId,
  getApiAccessToken,
  children,
}: {
  userId: string | undefined;
  getApiAccessToken: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const wallet = useWallet();
  const { extraSuperLikes, extraUndos } = wallet;
  const refreshWallet = wallet.refresh;
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Latest request wins: an older response (e.g. a slow refresh) never overwrites a newer one.
  const latestRequest = useRef(0);
  const apply = useCallback((request: Promise<Subscription>) => {
    const id = ++latestRequest.current;
    return request.then((next) => {
      if (id === latestRequest.current) setSubscription(next);
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getApiAccessToken()
      .then((token) => apply(api.getSubscription(token)))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey, apply, getApiAccessToken]);

  // Counters reset at local midnight; this re-renders readers of left() and usage when the day changes.
  const [today, setToday] = useState(() => new Date());
  useEffect(() => {
    const wait = nextMidnight(today).getTime() - Date.now() + 1000;
    const timer = setTimeout(() => setToday(new Date()), wait);
    return () => clearTimeout(timer);
  }, [today]);

  const reload = useCallback(() => {
    setFailed(false);
    setReloadKey((key) => key + 1);
  }, []);
  // A swipe may have used a bought extra, so the wallet is re-read with the plan.
  const refresh = useCallback(
    () =>
      Promise.all([
        getApiAccessToken()
          .then((token) => apply(api.getSubscription(token)))
          .catch((error) => console.warn("Could not refresh the plan", error)),
        refreshWallet(),
      ]).then(() => undefined),
    [apply, getApiAccessToken, refreshWallet],
  );
  // A new paid plan also pays its monthly bamboo.
  const changeTier = useCallback(
    (tier: TierId) =>
      apply(api.updateSubscription(tier)).then(() => refreshWallet()),
    [apply, refreshWallet],
  );
  const startBoost = useCallback(
    () => getApiAccessToken().then((token) => apply(api.startBoost(token))),
    [apply, getApiAccessToken],
  );
  // The lantern count lives in the wallet, so that is re-read too.
  const lightLantern = useCallback(
    () =>
      getApiAccessToken()
        .then((token) => apply(api.lightLantern(token)))
        .then(() => refreshWallet()),
    [apply, getApiAccessToken, refreshWallet],
  );

  const value = useMemo<SubscriptionValue>(() => {
    // Usage from a past day reads as 0, even if the app stayed open past midnight.
    const current = subscription && {
      ...subscription,
      usage: currentUsage(subscription.usage, today),
    };
    // Bought extras add to what is left of the daily limit.
    const extras: Record<UsageKind, number> = {
      likes: 0,
      superLikes: extraSuperLikes,
      undos: extraUndos,
    };
    const left = (kind: UsageKind) => {
      const daily = current
        ? remaining(current.tier, current.usage, kind)
        : null;
      return daily === null ? null : daily + extras[kind];
    };
    return {
      status: current ? "ready" : failed ? "error" : "loading",
      reload,
      subscription: current,
      tier: current?.tier ?? "free",
      refresh,
      left,
      blockedPerk: (direction) => {
        const kind = swipeLimit[direction];
        return kind && left(kind) === 0 ? kind : null;
      },
      changeTier,
      startBoost,
      lightLantern,
    };
  }, [
    subscription,
    failed,
    reload,
    refresh,
    changeTier,
    startBoost,
    lightLantern,
    today,
    extraSuperLikes,
    extraUndos,
  ]);

  return <SubscriptionContext value={value}>{children}</SubscriptionContext>;
}

export function useSubscription(): SubscriptionValue {
  const value = useContext(SubscriptionContext);
  if (!value)
    throw new Error("useSubscription must be used inside SubscriptionProvider");
  return value;
}
