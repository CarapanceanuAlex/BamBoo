import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../logic/shop.dart';
import '../models/wallet.dart';
import 'spend_ids.dart';
import 'user_scope.dart';

// value is null until loaded; failed says it could not be.
typedef WalletLoad = ({Wallet? value, bool failed});

// The signed-in user's wallet.
class WalletNotifier extends Notifier<WalletLoad> with UserScoped<WalletLoad> {
  int _request = 0;
  int _applied = 0;
  Timer? _claim;

  @override
  WalletLoad build() {
    _claim?.cancel();
    ref.onDispose(() => _claim?.cancel());
    if (watchUser() != null) refresh();
    return (value: null, failed: false);
  }

  void _show(Wallet wallet) {
    state = (value: wallet, failed: false);
    // Rebuilds readers when the daily claim opens again.
    _claim?.cancel();
    final wait = wallet.nextDailyClaimAt?.difference(DateTime.now());
    if (wait != null && !wait.isNegative) {
      _claim = Timer(wait + const Duration(seconds: 1), ref.notifyListeners);
    }
  }

  // Never throws; true when the wallet was read.
  Future<bool> refresh() async {
    final current = guard();
    final request = ++_request;
    try {
      final wallet = await ref.read(apiClientProvider).getWallet(await token());
      if (!current()) return false;
      // Dropped when a spend or a later read has answered since this one started.
      if (request > _applied) {
        _applied = request;
        _show(wallet);
      }
      return true;
    } catch (error) {
      debugPrint('Could not load the wallet: $error');
      // A wallet already shown stays.
      if (current() && state.value == null) {
        state = (value: null, failed: true);
      }
      return false;
    }
  }

  Future<void> reload() {
    state = (value: state.value, failed: false);
    return refresh();
  }

  // These throw the ApiError so the screen can show its message.
  Future<void> _change(
    Future<Wallet> Function(ApiClient api, String token) call,
  ) async {
    final current = guard();
    final wallet = await call(ref.read(apiClientProvider), await token());
    if (!current()) return;
    // A spend's answer always applies, and every read that started before now is stale.
    _applied = ++_request;
    _show(wallet);
  }

  // A charge once per clientId. When its outcome is unknown the balance is read again.
  Future<void> _spend(
    String key,
    Future<Wallet> Function(ApiClient api, String clientId, String token) call,
  ) async {
    final current = guard();
    try {
      await ref
          .read(spendIdsProvider)
          .spend(
            key,
            (clientId) => _change((api, token) => call(api, clientId, token)),
          );
    } catch (error) {
      if (current() && isUnclear(error)) await refresh();
      rethrow;
    }
  }

  Future<void> claimDaily() =>
      _change((api, token) => api.claimDailyBamboo(token));

  // Bamboo for extra super-likes and undos.
  Future<void> buy(ShopItem item) => _spend(
    'buy ${item.name}',
    (api, clientId, token) => api.buyItem(item, clientId, token),
  );

  // Coins for bamboo, a lantern or a flute.
  Future<void> exchange(ExchangeItem item) => _spend(
    'exchange ${item.name}',
    (api, clientId, token) => api.exchange(item, clientId, token),
  );

  // Coins for a locked post. The answer is the new wallet, so no later read is needed.
  Future<void> unlockPost(String postId) =>
      _change((api, token) => api.unlockMoodPost(postId, token));

  Future<void> playFlute() => _change((api, token) => api.playFlute(token));
}

final walletStoreProvider = NotifierProvider<WalletNotifier, WalletLoad>(
  WalletNotifier.new,
);

// The wallet itself; null until loaded.
final walletProvider = Provider<Wallet?>(
  (ref) => ref.watch(walletStoreProvider).value,
);
