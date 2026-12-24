import * as WebBrowser from "expo-web-browser";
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

import { ApiError, userMessage } from "../api";
import {
  startCheckout,
  waitForPayment,
  type CheckoutTarget,
} from "../api/payments";
import {
  isFinal,
  summarizeChecks,
  type PaymentCheck,
  type PaymentKind,
  type PaymentRound,
} from "../payments";
import {
  addPending,
  loadPending,
  removePending,
} from "../storage/pendingPayments";
import { useSession } from "./session";
import { useSubscription } from "./subscription";
import { useWallet } from "./wallet";

type PaymentSlot = {
  // A checkout is being started or looked up.
  busy: boolean;
  // How the last checkouts stand; "" when there is nothing to say.
  notice: string;
  // Why a checkout did not start.
  error: string;
  // Some payment has no final answer yet; `check` asks again.
  awaiting: boolean;
  // Goes up when a payment of this kind is credited.
  credits: number;
};

type PaymentsValue = {
  plan: PaymentSlot;
  pack: PaymentSlot;
  // Opens Mollie's checkout, after looking up older ones: if one of those was paid, no second one starts, and while
  // one is unfinished only a second tap starts another.
  // `onHandedOver` runs when the confirm sheet can close; it does not run when `error` was set.
  start: (target: CheckoutTarget, onHandedOver: () => void) => Promise<void>;
  check: (kind: PaymentKind) => Promise<unknown>;
  clearError: (kind: PaymentKind) => void;
};

const PaymentsContext = createContext<PaymentsValue | null>(null);

const kinds: PaymentKind[] = ["plan", "pack"];
const emptySlot: PaymentSlot = {
  busy: false,
  notice: "",
  error: "",
  awaiting: false,
  credits: 0,
};
const nothing = summarizeChecks([]);
const unread = summarizeChecks([
  { status: "error", message: "Could not read your payments. Try again." },
]);
// A lookup that hangs must not hold up later ones; the normal polling takes about 6 seconds.
const LOOKUP_TIMEOUT_MS = 30_000;

// Mollie test checkouts of the signed-in user. The backend credits a payment only when it is looked up, so each one is
// stored before the checkout opens and looked up at start-up, on return to the app and from "Check again" until its
// answer is final.
export function PaymentsProvider({ children }: { children: React.ReactNode }) {
  const { user } = useSession();
  return (
    <PaymentsStore key={user?.id ?? "signed-out"} userId={user?.id}>
      {children}
    </PaymentsStore>
  );
}

function PaymentsStore({
  userId,
  children,
}: {
  userId: string | undefined;
  children: React.ReactNode;
}) {
  const { getApiAccessToken } = useSession();
  const { refresh: refreshWallet } = useWallet();
  // Reads the wallet too: a plan credits its bamboo bonus.
  const { refresh: refreshPlan } = useSubscription();
  const [slots, setSlots] = useState<Record<PaymentKind, PaymentSlot>>({
    plan: emptySlot,
    pack: emptySlot,
  });

  const patch = useCallback(
    (kind: PaymentKind, change: Partial<PaymentSlot>) =>
      setSlots((prev) => ({ ...prev, [kind]: { ...prev[kind], ...change } })),
    [],
  );

  // Refs, because two taps can land before the busy state renders.
  const starting = useRef<Partial<Record<PaymentKind, boolean>>>({});
  // The user was told about an unfinished payment; the next tap starts another anyway.
  const warned = useRef<Partial<Record<PaymentKind, boolean>>>({});
  const rounds = useRef<Partial<Record<PaymentKind, Promise<PaymentRound>>>>(
    {},
  );

  const lookUp = useCallback(
    async (id: string): Promise<PaymentCheck> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          getApiAccessToken().then((token) => waitForPayment(id, 4, token)),
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () => reject(new Error("Payment lookup timed out")),
              LOOKUP_TIMEOUT_MS,
            );
          }),
        ]);
      } catch (error) {
        if (
          error instanceof ApiError &&
          error.status === 404 &&
          error.message === "Unknown payment."
        ) {
          return { status: "unknown" };
        }
        return {
          status: "error",
          message: userMessage(
            error,
            "Could not check the payment. Try again.",
          ),
        };
      } finally {
        clearTimeout(timer);
      }
    },
    [getApiAccessToken],
  );

  // Looks up every stored payment of a kind. Never rejects; one round per kind at a time.
  const check = useCallback(
    (kind: PaymentKind): Promise<PaymentRound> => {
      if (!userId) return Promise.resolve(nothing);
      const round = async (): Promise<PaymentRound> => {
        const ids = await loadPending(userId, kind).catch(() => null);
        if (!ids) {
          patch(kind, { notice: unread.notice, awaiting: true });
          return unread;
        }
        if (ids.length === 0) {
          // Another tab may have settled what this one was waiting for.
          patch(kind, { awaiting: false });
          return nothing;
        }
        patch(kind, { busy: true });
        const checks = await Promise.all(ids.map(lookUp));
        const result = summarizeChecks(checks);
        const credited = result.coins > 0 || result.tier !== null;
        // Before the credit is announced, so the screens show the new balance and plan.
        if (credited) await (kind === "plan" ? refreshPlan() : refreshWallet());
        await Promise.all(
          ids.map((id, i) =>
            isFinal(checks[i]) ? removePending(userId, kind, id) : undefined,
          ),
        );
        setSlots((prev) => ({
          ...prev,
          [kind]: {
            ...prev[kind],
            busy: starting.current[kind] ?? false,
            notice: result.notice,
            awaiting: result.awaiting,
            credits: prev[kind].credits + (credited ? 1 : 0),
          },
        }));
        return result;
      };
      return (rounds.current[kind] ??= round().finally(() => {
        delete rounds.current[kind];
      }));
    },
    [userId, lookUp, patch, refreshPlan, refreshWallet],
  );

  // At sign-in (also after the web page comes back from Mollie) and whenever the app is opened again.
  useEffect(() => {
    if (!userId) return;
    const checkAll = () => kinds.forEach((kind) => void check(kind));
    checkAll();
    const listener = AppState.addEventListener("change", (next) => {
      if (next === "active") checkAll();
    });
    return () => listener.remove();
  }, [userId, check]);

  const start = useCallback(
    async (target: CheckoutTarget, onHandedOver: () => void) => {
      const kind: PaymentKind = "pack" in target ? "pack" : "plan";
      if (!userId || starting.current[kind]) return;
      starting.current[kind] = true;
      patch(kind, { busy: true, error: "" });
      try {
        if (!warned.current[kind]) {
          const older = await check(kind);
          if (older.coins > 0 || older.tier) {
            onHandedOver();
            return;
          }
          if (older.awaiting) {
            warned.current[kind] = true;
            patch(kind, {
              error:
                "An earlier payment is not finished yet. If you did not pay it, tap again to start a new one.",
            });
            return;
          }
        }
        warned.current[kind] = false;
        let checkout;
        try {
          checkout = await startCheckout(target, await getApiAccessToken());
          await addPending(userId, kind, checkout.paymentId);
        } catch (error) {
          patch(kind, {
            error: userMessage(
              error,
              "Could not start the payment. Try again.",
            ),
          });
          return;
        }
        onHandedOver();
        if (Platform.OS === "web") {
          // The page leaves for Mollie; the stored id is looked up when it loads again.
          window.location.assign(checkout.checkoutUrl);
          return;
        }
        await WebBrowser.openAuthSessionAsync(
          checkout.checkoutUrl,
          checkout.returnUrl,
        ).catch(() => undefined);
        // Success or dismiss, Mollie decides what happened. A round from before this payment does not count.
        await rounds.current[kind];
        await check(kind);
      } finally {
        starting.current[kind] = false;
        patch(kind, { busy: false });
      }
    },
    [userId, check, getApiAccessToken, patch],
  );

  const clearError = useCallback(
    (kind: PaymentKind) => {
      warned.current[kind] = false;
      patch(kind, { error: "" });
    },
    [patch],
  );

  const value = useMemo(
    () => ({ ...slots, start, check, clearError }),
    [slots, start, check, clearError],
  );
  return <PaymentsContext value={value}>{children}</PaymentsContext>;
}

export function usePayments(): PaymentsValue {
  const value = useContext(PaymentsContext);
  if (!value)
    throw new Error("usePayments must be used inside PaymentsProvider");
  return value;
}
