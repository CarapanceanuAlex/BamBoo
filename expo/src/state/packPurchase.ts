import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { Platform, type View } from "react-native";

import { userMessage } from "../api";
import { pendingPayment, startCheckout, waitForPayment } from "../api/payments";
import { packById } from "../shop";
import { useBambooFly } from "./bambooFly";
import type { PackId } from "../types";
import { useWallet } from "./wallet";

const failureNotice: Record<"failed" | "canceled" | "expired", string> = {
  failed: "The payment failed. Please try again.",
  canceled: "Payment canceled. You were not charged.",
  expired: "The payment expired. Please try again.",
};

// Buying a bamboo pack through Mollie test checkout: same flow as the paywall (hosted page, poll or resume from
// sessionStorage on web), then credits the wallet. `returning` = the screen was opened with ?payment=pending.
export function usePackPurchase(
  returning: boolean,
  // The pack card to burst from; absent (web resume) the bundles start at the screen centre.
  sourceRef?: React.RefObject<View | null>,
) {
  const router = useRouter();
  const { status, wallet, creditPack } = useWallet();
  const fly = useBambooFly();
  // Read at credit time, after awaits, so it must not be a stale closure value.
  const bambooNow = useRef(0);
  const bamboo = wallet?.bamboo ?? 0;
  useEffect(() => {
    bambooNow.current = bamboo;
  }, [bamboo]);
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
    const result = await waitForPayment(paymentId);
    if (!mounted.current) return;
    if (result.status === "open") {
      setPendingId(paymentId);
      setNotice("Payment pending — we'll check again.");
      return;
    }
    if (result.status === "paid" && result.pack) {
      const before = bambooNow.current;
      const added = packById(result.pack).bamboo;
      fly.hold(before);
      try {
        await creditPack(result.pack, paymentId);
      } catch {
        fly.release();
        // The money is taken; keep the id so Check again credits it (the mock never credits one payment twice).
        if (mounted.current) {
          setPendingId(paymentId);
          setNotice("Payment received — adding bamboo failed. Try again.");
        }
        return;
      }
      clearStored();
      // Never lets the animation break the purchase; the counter falls back to the real number.
      void fly
        .fly({ from: sourceRef, fromValue: before, toValue: before + added })
        .catch(() => fly.release());
      if (!mounted.current) return;
      setPendingId(null);
      setNotice(`+${packById(result.pack).bamboo} bamboo added. Thank you!`);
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
        checkout = await startCheckout({ pack });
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
    if (!pendingId) return;
    setBusy(true);
    try {
      await settleSafe(pendingId);
    } finally {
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
    // Deferred a tick so no state is set during the effect itself.
    void Promise.resolve().then(() => settleSafe(id));
    // settleSafe only reads refs, state setters and creditPack; running once per ready wallet is intended.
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
