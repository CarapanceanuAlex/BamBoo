import 'dart:async';

import 'package:flutter/widgets.dart' show AppLifecycleListener, debugPrint;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../logic/tiers.dart';
import '../models/subscription.dart';
import '../models/wallet.dart';
import 'spend_ids.dart';
import 'user_scope.dart';
import 'wallet.dart';

// The plan and today's limits.
class Plan {
  const Plan([this.subscription, this.wallet, this.failed = false]);

  // Null until loaded.
  final Subscription? subscription;
  final Wallet? wallet;
  // The plan could not be loaded at all.
  final bool failed;

  // Free until loaded, so nothing paid shows by mistake.
  TierId get tier => subscription?.tier ?? TierId.free;

  // Remaining uses today plus bought extras; null = unlimited or unknown, then the server decides.
  int? left(Perk kind) {
    final current = subscription;
    if (current == null) return null;
    final daily = remaining(
      current.tier,
      currentUsage(current.usage, DateTime.now()),
      kind,
    );
    if (daily == null) return null;
    return daily +
        switch (kind) {
          Perk.superLikes => wallet?.extraSuperLikes ?? 0,
          Perk.undos => wallet?.extraUndos ?? 0,
          _ => 0,
        };
  }

  // The limit this swipe would hit right now; the server still has the last word.
  Perk? blockedPerk(SwipeDirection direction) {
    final kind = direction.limit;
    return kind != null && left(kind) == 0 ? kind : null;
  }
}

// value is null until loaded; failed says it could not be.
typedef PlanLoad = ({Subscription? value, bool failed});

class SubscriptionNotifier extends Notifier<PlanLoad>
    with UserScoped<PlanLoad> {
  int _request = 0;
  int _applied = 0;

  @override
  PlanLoad build() {
    // The counters reset at local midnight, also while the app stays open.
    Timer? midnight;
    void arm() {
      midnight?.cancel();
      final now = DateTime.now();
      midnight = Timer(
        nextMidnight(now).difference(now) + const Duration(seconds: 1),
        () {
          ref.notifyListeners();
          arm();
        },
      );
    }

    if (watchUser() != null) {
      arm();
      _read();
      // A timer does not run while the device sleeps, so midnight may have passed unnoticed.
      final lifecycle = AppLifecycleListener(
        onResume: () {
          arm();
          ref.notifyListeners();
          refresh();
        },
      );
      ref.onDispose(lifecycle.dispose);
    }
    ref.onDispose(() => midnight?.cancel());
    return (value: null, failed: false);
  }

  // Never throws; true when the plan was read.
  Future<bool> _read() async {
    final current = guard();
    final request = ++_request;
    try {
      final next = await ref
          .read(apiClientProvider)
          .getSubscription(await token());
      if (!current()) return false;
      // Dropped when a change or a later read has answered since this one started.
      if (request > _applied) {
        _applied = request;
        state = (value: next, failed: false);
      }
      return true;
    } catch (error) {
      debugPrint('Could not load the plan: $error');
      // A plan already shown stays.
      if (current() && state.value == null) {
        state = (value: null, failed: true);
      }
      return false;
    }
  }

  Future<bool> reload() {
    state = (value: state.value, failed: false);
    return _read();
  }

  // After a counted action. A swipe may have used a bought extra, so the wallet is read too.
  Future<void> refresh() =>
      Future.wait([_read(), ref.read(walletStoreProvider.notifier).refresh()]);

  // These throw the ApiError so the screen can show its message.
  Future<void> _change(
    Future<Subscription> Function(ApiClient api, String token) call,
  ) async {
    final current = guard();
    final next = await call(ref.read(apiClientProvider), await token());
    if (!current()) return;
    // A change's answer always applies, and every read that started before now is stale.
    _applied = ++_request;
    state = (value: next, failed: false);
  }

  // Back to Free at once.
  Future<void> cancelPlan() =>
      _change((api, token) => api.cancelSubscription(token));

  Future<void> startBoost() => _change((api, token) => api.startBoost(token));

  // Uses a lantern: a 30-minute boost on any plan. The count lives in the wallet, read again after.
  Future<void> lightLantern() async {
    final current = guard();
    try {
      await ref
          .read(spendIdsProvider)
          .spend(
            'lantern',
            (clientId) =>
                _change((api, token) => api.lightLantern(clientId, token)),
          );
    } catch (error) {
      if (current() && isUnclear(error)) await refresh();
      rethrow;
    }
    if (current()) await ref.read(walletStoreProvider.notifier).refresh();
  }
}

final subscriptionProvider = NotifierProvider<SubscriptionNotifier, PlanLoad>(
  SubscriptionNotifier.new,
);

final planProvider = Provider<Plan>((ref) {
  final (:value, :failed) = ref.watch(subscriptionProvider);
  return Plan(value, ref.watch(walletProvider), failed);
});
