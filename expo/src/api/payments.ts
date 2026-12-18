import * as Linking from "expo-linking";
import { Platform } from "react-native";

import { ApiError, backendBaseUrl } from "./index";
import { isPendingFresh, type PaymentStatus } from "../payments";
import type { PackId, TierId } from "../types";

// Calls the server routes src/app/api/payments*; the Mollie key never reaches the client.
const PENDING_KEY = "bamboo.pendingPayment";

export type Checkout = {
  paymentId: string;
  checkoutUrl: string;
  // Where Mollie sends the customer afterwards (and what the native browser session waits for).
  returnUrl: string;
};

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      typeof data.error === "string"
        ? data.error
        : `Payment request failed (${res.status})`,
      res.status,
    );
  }
  return data;
}

// A plan goes back to the paywall, a coin pack back to the Shop.
export type CheckoutTarget = { tier: TierId } | { pack: PackId };

export async function startCheckout(
  target: CheckoutTarget,
  accessToken?: string,
): Promise<Checkout> {
  // The web page itself is redirected away, so it comes back to the same screen and resumes from sessionStorage.
  const screen = "pack" in target ? "shop" : "paywall";
  const returnUrl =
    Platform.OS === "web"
      ? `${window.location.origin}/${screen}?payment=pending`
      : Linking.createURL(screen);
  const baseUrl = accessToken ? backendBaseUrl() : "";
  if (accessToken && !baseUrl) {
    throw new ApiError("The backend URL is not configured.", 503);
  }
  const data = await readJson(
    await fetch(`${baseUrl}/api/${accessToken ? "v1/" : ""}payments`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({ ...target, redirectUrl: returnUrl }),
    }),
  );
  if (
    typeof data.paymentId !== "string" ||
    typeof data.checkoutUrl !== "string"
  ) {
    throw new Error("Payment response incomplete");
  }
  return {
    paymentId: data.paymentId,
    checkoutUrl: data.checkoutUrl,
    returnUrl,
  };
}

export async function getPaymentStatus(
  id: string,
  accessToken?: string,
): Promise<{
  status: PaymentStatus;
  tier: TierId | null;
  pack: PackId | null;
}> {
  const baseUrl = accessToken ? backendBaseUrl() : "";
  if (accessToken && !baseUrl) {
    throw new ApiError("The backend URL is not configured.", 503);
  }
  const data = await readJson(
    await fetch(
      `${baseUrl}/api/${accessToken ? "v1/" : ""}payments/${encodeURIComponent(id)}`,
      accessToken
        ? { headers: { Authorization: `Bearer ${accessToken}` } }
        : undefined,
    ),
  );
  return {
    status: data.status as PaymentStatus,
    tier: (data.tier as TierId | null) ?? null,
    pack: (data.pack as PackId | null) ?? null,
  };
}

// Mollie may still say "open" right after the browser closes, so look a few times with a growing pause.
export async function waitForPayment(
  id: string,
  attempts = 4,
  accessToken?: string,
) {
  let result = await getPaymentStatus(id, accessToken);
  for (let i = 1; i < attempts && result.status === "open"; i++) {
    await new Promise((resolve) => setTimeout(resolve, 1000 * i));
    result = await getPaymentStatus(id, accessToken);
  }
  return result;
}

// Web only: the payment id survives the full-page redirect to Mollie and back.
// One slot per kind, so opening the paywall can't drop a pending pack payment (or the Shop a plan payment).
export type PendingKind = "plan" | "pack";
const pendingKey = (kind: PendingKind) => `${PENDING_KEY}.${kind}`;

export const pendingPayment = {
  save: (kind: PendingKind, id: string) =>
    window.sessionStorage.setItem(
      pendingKey(kind),
      JSON.stringify({ id, at: Date.now() }),
    ),
  // Stale or unreadable entries are abandoned checkouts: dropped, not returned.
  read: (kind: PendingKind): string | null => {
    if (typeof window === "undefined") return null;
    try {
      const saved = JSON.parse(
        window.sessionStorage.getItem(pendingKey(kind)) ?? "null",
      ) as { id?: unknown; at?: unknown } | null;
      if (
        saved &&
        typeof saved.id === "string" &&
        typeof saved.at === "number" &&
        isPendingFresh(saved.at, Date.now())
      ) {
        return saved.id;
      }
    } catch {
      // fall through and clear
    }
    pendingPayment.clear(kind);
    return null;
  },
  clear: (kind: PendingKind) =>
    window.sessionStorage.removeItem(pendingKey(kind)),
};
