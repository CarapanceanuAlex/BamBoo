import AsyncStorage from "@react-native-async-storage/async-storage";

import type { PaymentKind } from "../payments";

// Checkouts without a final answer. The backend credits a payment only when it is looked up, so a forgotten id is
// lost money. One key per payment: two tabs or a check during a purchase can't overwrite each other's ids.
const prefix = (userId: string, kind: PaymentKind) =>
  `bamboo.pendingPayment.v2.${userId}.${kind}.`;

// Rejects when the store can't be read.
export async function loadPending(
  userId: string,
  kind: PaymentKind,
): Promise<string[]> {
  const start = prefix(userId, kind);
  return (await AsyncStorage.getAllKeys())
    .filter((key) => key.startsWith(start))
    .map((key) => key.slice(start.length));
}

// Rejects when it could not be stored: the checkout must not open then.
export const addPending = (userId: string, kind: PaymentKind, id: string) =>
  AsyncStorage.setItem(prefix(userId, kind) + id, "1");

// Never throws: a leftover only means one more check, and the backend never credits twice.
export async function removePending(
  userId: string,
  kind: PaymentKind,
  id: string,
): Promise<void> {
  try {
    await AsyncStorage.removeItem(prefix(userId, kind) + id);
  } catch {
    // ignore
  }
}
