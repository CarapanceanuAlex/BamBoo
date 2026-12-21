import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import { userMessage } from "../api";
import { useCurrencyBurst } from "../components/CurrencyBurst";
import { pendingPayment, startCheckout, waitForPayment } from "../api/payments";
import { packById } from "../shop";
import type { PackId } from "../types";
import { useWallet } from "./wallet";
import { useSession } from "./session";

const failureNotice: Record<"failed" | "canceled" | "expired", string> = {
  failed: "The payment failed. Please try again.",
  canceled: "Payment canceled. You were not charged.",
  expired: "The payment expired. Please try again.",
};

// Buying a coin pack through Mollie test checkout: same flow as the paywall (hosted page, poll or resume from
// sessionStorage on web), then credits the wallet (the Shop hero counts the coins up). `returning` = the screen was opened with ?payment=pending.
export function usePackPurchase(returning: boolean) {
  const router = useRouter();
  const { status, refresh: refreshWallet } = useWallet();
  const { getApiAccessToken } = useSession();
  const burst = useCurrencyBurst();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  // A payment Mollie has not finished yet, or a paid one whose credit failed; Check again re-runs it.
  const [pendingId, setPendingId] = useState<string | null>(null);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // A ref, because two taps can land before the busy state renders.
  const starting = useRef(false);

  const clearStored = () => {
    if (Platform.OS === "web") pendingPayment.clear("pack");
  };

  const settle = async (paymentId: string) => {
    const result = await waitForPayment(
      paymentId,
      4,
      await getApiAccessToken(),
    );
    if (!mounted.current) return;
    if (result.status === "open") {
      setPendingId(paymentId);
      setNotice("Payment pending — we'll check again.");
      return;
    }
    if (result.status === "paid" && result.pack) {
      try {
        await refreshWallet();
      } catch {
        // The money is taken; keep the id so Check again credits it (the mock never credits one payment twice).
        if (mounted.current) {
          setPendingId(paymentId);
          setNotice("Payment received — adding coins failed. Try again.");
        }
        return;
      }
      clearStored();
      if (!mounted.current) return;
      burst("coin");
      setPendingId(null);
      setNotice(`+${packById(result.pack).coins} coins added. Thank you!`);
      return;
    }
    clearStored();
    setPendingId(null);
    setNotice(
      result.status === "paid"
        ? "Payment received but the pack is unknown. Contact support."
        : failureNotice[result.status],
    );
  };

  // A failed lookup leaves the payment unknown, so keep it pending and offer Check again.
  const settleSafe = (paymentId: string) =>
    settle(paymentId).catch((e) => {
      if (!mounted.current) return;
      setPendingId(paymentId);
      setNotice(userMessage(e, "Could not check the payment. Try again."));
    });

  // Resolves true once the checkout was handed over (so the confirm sheet can close).
  const start = async (pack: PackId) => {
    if (starting.current) return false;
    starting.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      let checkout;
      try {
        checkout = await startCheckout({ pack }, await getApiAccessToken());
      } catch (e) {
        if (mounted.current) {
          setError(userMessage(e, "Could not start the payment. Try again."));
        }
        return false;
      }
      if (Platform.OS === "web") {
        // The page leaves for Mollie; the id waits in sessionStorage for the way back.
        pendingPayment.save("pack", checkout.paymentId);
        window.location.assign(checkout.checkoutUrl);
        return true;
      }
      await WebBrowser.openAuthSessionAsync(
        checkout.checkoutUrl,
        checkout.returnUrl,
      ).catch(() => undefined);
      await settleSafe(checkout.paymentId);
      return true;
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const retry = async () => {
    if (!pendingId || starting.current) return;
    starting.current = true;
    setBusy(true);
    try {
      await settleSafe(pendingId);
    } finally {
      starting.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  // Back from Mollie on web: the page reloaded, so check the stored payment once the wallet has loaded.
  // A plain visit drops any abandoned id instead.
  const resumed = useRef(false);
  useEffect(() => {
    if (Platform.OS !== "web" || status !== "ready" || resumed.current) return;
    resumed.current = true;
    if (!returning) {
      pendingPayment.clear("pack");
      return;
    }
    const id = pendingPayment.read("pack");
    // Drop the param so a later visit is a plain one.
    router.setParams({ payment: undefined });
    if (!id) return;
    // Hold new purchases while it settles, or a second checkout would overwrite the stored id.
    starting.current = true;
    // Deferred a tick so no state is set during the effect itself.
    void Promise.resolve().then(async () => {
      setBusy(true);
      try {
        await settleSafe(id);
      } finally {
        starting.current = false;
        if (mounted.current) setBusy(false);
      }
    });
    // settleSafe only reads refs, state setters and refreshWallet; running once per ready wallet is intended.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return {
    busy,
    error,
    notice,
    awaiting: pendingId !== null,
    start,
    retry,
    clearError: () => setError(""),
  };
}
