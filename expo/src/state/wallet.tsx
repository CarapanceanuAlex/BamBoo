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
import type { ExchangeItemId, PackId, ShopItemId, Wallet } from "../types";
import { useSession } from "./session";

type WalletValue = {
  status: "loading" | "ready" | "error";
  reload: () => void;
  wallet: Wallet | null;
  // Extras owned; 0 until loaded.
  extraSuperLikes: number;
  extraUndos: number;
  coins: number;
  lanterns: number;
  flutes: number;
  // The free daily claim is possible now (re-checked at the claim's next date).
  canClaim: boolean;
  // Quiet re-read after a swipe may have used an extra; never rejects.
  refresh: () => Promise<void>;
  // These reject with the ApiError so the screen can show its message.
  claimDaily: () => Promise<void>;
  buy: (itemId: ShopItemId) => Promise<void>;
  // Coins for bamboo, a lantern or a flute.
  exchange: (itemId: ExchangeItemId) => Promise<void>;
  // Uses a flute: who liked you is visible for 24 hours.
  playFlute: () => Promise<void>;
  // After a paid test payment (the mock stands in for the backend's webhook).
  creditPack: (packId: PackId, paymentId: string) => Promise<void>;
};

const WalletContext = createContext<WalletValue | null>(null);

// Client cache of GET /me/wallet, per user.
export function WalletProvider({ children }: { children: React.ReactNode }) {
  const { user, getApiAccessToken } = useSession();
  // The key remounts the store, so one user's bamboo never shows for the next.
  return (
    <WalletStore
      key={user?.id ?? "signed-out"}
      userId={user?.id}
      getApiAccessToken={getApiAccessToken}
    >
      {children}
    </WalletStore>
  );
}

function WalletStore({
  userId,
  getApiAccessToken,
  children,
}: {
  userId: string | undefined;
  getApiAccessToken: () => Promise<string | undefined>;
  children: React.ReactNode;
}) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Latest request wins: an older response never overwrites a newer one.
  const latestRequest = useRef(0);
  const apply = useCallback((request: Promise<Wallet>) => {
    const id = ++latestRequest.current;
    return request.then((next) => {
      if (id === latestRequest.current) setWallet(next);
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getApiAccessToken()
      .then((token) => apply(api.getWallet(token)))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [userId, reloadKey, apply, getApiAccessToken]);

  // Re-render when the daily claim opens again.
  const [now, setNow] = useState(() => Date.now());
  const nextClaim = wallet?.nextDailyClaimAt;
  useEffect(() => {
    if (!nextClaim) return;
    const wait = new Date(nextClaim).getTime() - Date.now() + 1000;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(wait, 0));
    return () => clearTimeout(timer);
  }, [nextClaim]);

  const reload = useCallback(() => {
    setFailed(false);
    setReloadKey((key) => key + 1);
  }, []);
  const refresh = useCallback(
    () =>
      getApiAccessToken()
        .then((token) => apply(api.getWallet(token)))
        .catch((error) => console.warn("Could not refresh the wallet", error)),
    [apply, getApiAccessToken],
  );
  const claimDaily = useCallback(
    () =>
      getApiAccessToken().then((token) => apply(api.claimDailyBamboo(token))),
    [apply, getApiAccessToken],
  );
  const buy = useCallback(
    (itemId: ShopItemId) =>
      getApiAccessToken().then((token) => apply(api.buyItem(itemId, token))),
    [apply, getApiAccessToken],
  );
  const exchange = useCallback(
    (itemId: ExchangeItemId) =>
      getApiAccessToken().then((token) => apply(api.exchange(itemId, token))),
    [apply, getApiAccessToken],
  );
  const playFlute = useCallback(
    () => getApiAccessToken().then((token) => apply(api.playFlute(token))),
    [apply, getApiAccessToken],
  );
  const creditPack = useCallback(
    (packId: PackId, paymentId: string) =>
      apply(api.creditCoinPack(packId, paymentId)),
    [apply],
  );

  const value = useMemo<WalletValue>(
    () => ({
      status: wallet ? "ready" : failed ? "error" : "loading",
      reload,
      wallet,
      extraSuperLikes: wallet?.extraSuperLikes ?? 0,
      extraUndos: wallet?.extraUndos ?? 0,
      coins: wallet?.coins ?? 0,
      lanterns: wallet?.lanterns ?? 0,
      flutes: wallet?.flutes ?? 0,
      canClaim: wallet
        ? !wallet.nextDailyClaimAt ||
          now >= new Date(wallet.nextDailyClaimAt).getTime()
        : false,
      refresh,
      claimDaily,
      buy,
      exchange,
      playFlute,
      creditPack,
    }),
    [
      wallet,
      failed,
      now,
      reload,
      refresh,
      claimDaily,
      buy,
      exchange,
      playFlute,
      creditPack,
    ],
  );

  return <WalletContext value={value}>{children}</WalletContext>;
}

export function useWallet(): WalletValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error("useWallet must be used inside WalletProvider");
  return value;
}
