import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import 'session.dart';

// Only a success or a 4xx refusal says whether a spend was charged. A 401 does not: it is refused
// before the clientId is looked at, so an earlier try may have been charged.
bool isUnclear(Object error) {
  if (error is! ApiError) return true;
  final status = error.status;
  return status == null || status == 401 || status < 400 || status >= 500;
}

// New for every send, so the server can tell a resend from a second one.
String newClientId() =>
    '${DateTime.now().microsecondsSinceEpoch}-${Random().nextInt(1 << 32)}';

// The clientId of each spend without a clear answer, so the next tap for it cannot charge twice.
class SpendIds {
  final _ids = <String, String>{};

  // `key` names the item and amount.
  Future<void> spend(
    String key,
    Future<void> Function(String clientId) send,
  ) async {
    final id = _ids[key] ??= newClientId();
    try {
      await send(id);
    } catch (error) {
      if (!isUnclear(error)) _ids.remove(key);
      rethrow;
    }
    _ids.remove(key);
  }
}

// One set per signed-in user.
final spendIdsProvider = Provider<SpendIds>((ref) {
  ref.watch(sessionProvider.select((s) => s.user?.id));
  return SpendIds();
});
