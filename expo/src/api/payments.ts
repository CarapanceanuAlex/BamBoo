import * as Linking from "expo-linking";
import { Platform } from "react-native";

import { backendJSON } from "./index";
import type { PaymentStatus } from "../payments";
import type { PackId, TierId } from "../types";

// Calls the backend's /api/v1/payments; the Mollie key stays on the server.

export type Checkout = {
  paymentId: string;
  checkoutUrl: string;
  // Where Mollie sends the customer afterwards (and what the native browser session waits for).
  returnUrl: string;
};

const asRecord = (body: unknown): Record<string, unknown> =>
  typeof body === "object" && body !== null
    ? (body as Record<string, unknown>)
    : {};

// A plan goes back to the paywall, a coin pack back to the Shop.
export type CheckoutTarget = { tier: TierId } | { pack: PackId };

export async function startCheckout(
  target: CheckoutTarget,
  accessToken?: string,
): Promise<Checkout> {
  // The web page itself is redirected away, so it comes back to the same screen; the stored payment is looked up there.
  const screen = "pack" in target ? "shop" : "paywall";
  const returnUrl =
    Platform.OS === "web"
      ? `${window.location.origin}/${screen}${screen === "paywall" ? "?payment=pending" : ""}`
      : Linking.createURL(screen);
  const data = asRecord(
    await backendJSON("/api/v1/payments", accessToken, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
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
  const data = asRecord(
    await backendJSON(
      `/api/v1/payments/${encodeURIComponent(id)}`,
      accessToken,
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
