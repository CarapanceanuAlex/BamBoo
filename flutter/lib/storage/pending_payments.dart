// The checkouts still waiting for the backend's final answer, so none is lost when the app is killed.
// The backend credits a payment only when it is looked up, so a forgotten id is lost money.
import 'package:shared_preferences/shared_preferences.dart';

import '../logic/payments.dart';

String _key(String userId, PaymentKind kind) =>
    'bamboo.pendingPayments.v2.${kind.name}.$userId';

// Oldest first.
List<String> loadPending(
  SharedPreferences? store,
  String userId,
  PaymentKind kind,
) {
  try {
    return store?.getStringList(_key(userId, kind)) ?? const [];
  } catch (_) {
    return const [];
  }
}

// False when it could not be stored.
Future<bool> addPending(
  SharedPreferences? store,
  String userId,
  PaymentKind kind,
  String paymentId,
) async {
  try {
    return await store?.setStringList(_key(userId, kind), [
          ...loadPending(store, userId, kind),
          paymentId,
        ]) ??
        false;
  } catch (_) {
    return false;
  }
}

Future<void> removePending(
  SharedPreferences? store,
  String userId,
  PaymentKind kind,
  String paymentId,
) async {
  try {
    await store?.setStringList(_key(userId, kind), [
      for (final id in loadPending(store, userId, kind))
        if (id != paymentId) id,
    ]);
  } catch (_) {
    // A leftover only means one more check; the backend never credits twice.
  }
}
