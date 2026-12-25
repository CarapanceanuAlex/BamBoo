import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../models/mood.dart';
import 'user_scope.dart';
import 'wallet.dart';

typedef EarningsLoad = ({CreatorEarnings? value, bool failed});

// What my coin-priced posts earned; read every time the page is opened.
class EarningsNotifier extends Notifier<EarningsLoad>
    with UserScoped<EarningsLoad> {
  @override
  EarningsLoad build() {
    if (watchUser() != null) _load();
    return (value: null, failed: false);
  }

  Future<void> _load() async {
    final current = guard();
    try {
      final earnings = await ref
          .read(apiClientProvider)
          .getEarnings(await token());
      if (!current()) return;
      state = (value: earnings, failed: false);
      // Unlocks went into the wallet, so the coin counter catches up.
      ref.read(walletStoreProvider.notifier).refresh();
    } catch (error) {
      debugPrint('Could not load earnings: ${error.runtimeType}');
      if (current()) state = (value: null, failed: true);
    }
  }

  void reload() {
    state = (value: null, failed: false);
    newRun();
    _load();
  }
}

final earningsProvider =
    NotifierProvider.autoDispose<EarningsNotifier, EarningsLoad>(
      EarningsNotifier.new,
    );
