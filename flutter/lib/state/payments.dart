import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart' show AppLifecycleListener;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../logic/payments.dart';
import '../logic/tiers.dart';
import '../models/payment.dart';
import '../storage/pending_payments.dart';
import '../storage/preferences.dart';
import 'launcher.dart';
import 'subscription.dart';
import 'user_scope.dart';
import 'wallet.dart';

// How the pending checkouts of one kind stand, the one that needs the most attention first.
sealed class PaymentStatusNotice {
  const PaymentStatusNotice(this.rank);

  final int rank;
}

// Paid, but the wallet or plan could not be read again.
class ReloadFailed extends PaymentStatusNotice {
  const ReloadFailed() : super(3);
}

class CheckFailed extends PaymentStatusNotice {
  const CheckFailed(this.message) : super(2);

  // The backend's.
  final String message;
}

class OpenFailed extends PaymentStatusNotice {
  const OpenFailed() : super(1);
}

class Waiting extends PaymentStatusNotice {
  const Waiting() : super(0);
}

// How a checkout ended.
sealed class PaymentOutcome {
  const PaymentOutcome();
}

// Money that arrived; a later failed checkout never replaces this.
sealed class Credited extends PaymentOutcome {
  const Credited();
}

class CoinsAdded extends Credited {
  const CoinsAdded(this.coins);

  final int coins;
}

class PlanPaid extends Credited {
  const PlanPaid(this.tier);

  final TierId tier;
}

// Ended without a charge, or with nothing the app knows.
class Unpaid extends PaymentOutcome {
  const Unpaid(this.reason);

  final UnpaidReason reason;
}

enum UnpaidReason { failed, canceled, expired, unknownPayment, unknownProduct }

// Why a checkout did not start.
sealed class StartFailure {
  const StartFailure();
}

class StillPending extends StartFailure {
  const StillPending();
}

class NotStarted extends StartFailure {
  const NotStarted(this.message);

  final String message;
}

@immutable
class PaymentSlot {
  const PaymentSlot({
    this.pendingIds = const [],
    this.busy = false,
    this.status,
    this.outcome,
    this.startFailure,
  });

  // The payments still to be settled, oldest first.
  final List<String> pendingIds;
  // A checkout is being started or checked.
  final bool busy;
  // Null when nothing is pending.
  final PaymentStatusNotice? status;
  final PaymentOutcome? outcome;
  final StartFailure? startFailure;

  PaymentSlot copyWith({
    List<String>? pendingIds,
    bool? busy,
    PaymentStatusNotice? Function()? status,
    PaymentOutcome? Function()? outcome,
    StartFailure? Function()? startFailure,
  }) => PaymentSlot(
    pendingIds: pendingIds ?? this.pendingIds,
    busy: busy ?? this.busy,
    status: status == null ? this.status : status(),
    outcome: outcome == null ? this.outcome : outcome(),
    startFailure: startFailure == null ? this.startFailure : startFailure(),
  );
}

@immutable
class Payments {
  const Payments({
    this.plan = const PaymentSlot(),
    this.pack = const PaymentSlot(),
    this.paidPlan,
    this.packsPaid = 0,
  });

  final PaymentSlot plan;
  final PaymentSlot pack;
  // The last plan paid; `count` tells a new one from the same plan again.
  final ({int count, TierId tier})? paidPlan;
  // Coin packs credited since sign-in.
  final int packsPaid;

  PaymentSlot slot(PaymentKind kind) => kind == PaymentKind.plan ? plan : pack;

  Payments withSlot(PaymentKind kind, PaymentSlot slot) => Payments(
    plan: kind == PaymentKind.plan ? slot : plan,
    pack: kind == PaymentKind.pack ? slot : pack,
    paidPlan: paidPlan,
    packsPaid: packsPaid,
  );

  Payments credited({TierId? tier}) => Payments(
    plan: plan,
    pack: pack,
    paidPlan: tier == null
        ? paidPlan
        : (count: (paidPlan?.count ?? 0) + 1, tier: tier),
    packsPaid: tier == null ? packsPaid + 1 : packsPaid,
  );
}

// Mollie test checkout. The backend decides what was bought and credits it, only while the payment
// is looked up. So each one is stored until a final answer, and checked on start-up, on resume, when
// a link opens the app and from "Check again".
class PaymentsNotifier extends Notifier<Payments> with UserScoped<Payments> {
  String? _userId;
  // Checks under way by payment id, so a resume and a return link handle it once.
  var _checks = <String, Future<void>>{};
  var _starting = <PaymentKind>{};
  var _statuses = <String, PaymentStatusNotice>{};
  var _pauses = <Timer, Completer<void>>{};

  @override
  Payments build() {
    _checks = {};
    _starting = {};
    _statuses = {};
    _pauses = {};
    final pauses = _pauses;
    ref.onDispose(() {
      for (final MapEntry(key: timer, value: done) in pauses.entries) {
        timer.cancel();
        done.complete();
      }
      pauses.clear();
    });
    final userId = _userId = watchUser();
    if (userId == null) return const Payments();
    final lifecycle = AppLifecycleListener(onResume: checkAll);
    ref.onDispose(lifecycle.dispose);
    final store = ref.watch(preferencesProvider);
    var payments = const Payments();
    for (final kind in PaymentKind.values) {
      final ids = loadPending(store, userId, kind);
      if (ids.isEmpty) continue;
      payments = payments.withSlot(
        kind,
        PaymentSlot(pendingIds: ids, status: const Waiting()),
      );
    }
    scheduleMicrotask(checkAll);
    return payments;
  }

  void _set(PaymentKind kind, PaymentSlot Function(PaymentSlot slot) change) =>
      state = state.withSlot(kind, change(state.slot(kind)));

  PaymentStatusNotice? _status(List<String> ids) {
    PaymentStatusNotice? worst;
    for (final id in ids) {
      final status = _statuses[id] ?? const Waiting();
      if (worst == null || status.rank > worst.rank) worst = status;
    }
    return worst;
  }

  void _setStatus(PaymentKind kind, String id, PaymentStatusNotice status) {
    _statuses[id] = status;
    _set(kind, (s) => s.copyWith(status: () => _status(s.pendingIds)));
  }

  Future<void> checkAll() async {
    if (!ref.mounted) return;
    await Future.wait([for (final kind in PaymentKind.values) check(kind)]);
  }

  // Looks every pending payment of a kind up and acts on its status. Never throws.
  Future<void> check(PaymentKind kind) {
    final checks = _checks;
    return Future.wait([
      for (final id in state.slot(kind).pendingIds)
        checks[id] ??= _check(kind, id).whenComplete(() {
          checks.remove(id);
        }),
    ]);
  }

  bool _busy(PaymentKind kind, {String? except}) =>
      _starting.contains(kind) ||
      state
          .slot(kind)
          .pendingIds
          .any((id) => id != except && _checks.containsKey(id));

  Future<void> _check(PaymentKind kind, String id) async {
    final current = guard();
    // Also called while providers are building.
    await null;
    if (!current()) return;
    _set(kind, (s) => s.copyWith(busy: true));
    try {
      final result = await _wait(id, current);
      if (!current()) return;
      switch (result.status) {
        case PaymentStatus.open:
          _setStatus(kind, id, const Waiting());
        case PaymentStatus.paid:
          await _paid(kind, id, result, current);
        case PaymentStatus.failed:
          await _settle(kind, id, const Unpaid(UnpaidReason.failed));
        case PaymentStatus.canceled:
          await _settle(kind, id, const Unpaid(UnpaidReason.canceled));
        case PaymentStatus.expired:
          await _settle(kind, id, const Unpaid(UnpaidReason.expired));
      }
    } catch (error) {
      // Only the type: the message can hold the payment id.
      debugPrint('Could not check a payment: ${error.runtimeType}');
      if (!current()) return;
      // Final: the backend does not have it. Anything else is unknown, so it stays.
      if (error is ApiError &&
          error.status == 404 &&
          error.message == 'Unknown payment.') {
        await _settle(kind, id, const Unpaid(UnpaidReason.unknownPayment));
      } else {
        _setStatus(
          kind,
          id,
          CheckFailed(
            userMessage(error, 'Could not check the payment. Try again.'),
          ),
        );
      }
    } finally {
      if (current()) {
        _set(kind, (s) => s.copyWith(busy: _busy(kind, except: id)));
      }
    }
  }

  // Mollie may still say "open" right after the browser closes, so look a few times with a growing pause.
  Future<PaymentResult> _wait(String id, bool Function() current) async {
    final api = ref.read(apiClientProvider);
    var result = await api.getPayment(id, await token());
    for (var i = 1; i < 4 && result.status == PaymentStatus.open; i++) {
      await _pause(Duration(seconds: i));
      if (!current()) break;
      result = await api.getPayment(id, await token());
    }
    return result;
  }

  // A delay that is cancelled with the store.
  Future<void> _pause(Duration length) {
    final done = Completer<void>();
    final pauses = _pauses;
    late final Timer timer;
    timer = Timer(length, () {
      pauses.remove(timer);
      done.complete();
    });
    pauses[timer] = done;
    return done.future;
  }

  Future<void> _paid(
    PaymentKind kind,
    String id,
    PaymentResult result,
    bool Function() current,
  ) async {
    final tier = result.tier;
    final pack = result.pack;
    if (kind == PaymentKind.plan ? tier == null : pack == null) {
      await _settle(kind, id, const Unpaid(UnpaidReason.unknownProduct));
      return;
    }
    // A plan also credits its bamboo bonus.
    final reloaded = await Future.wait([
      ref.read(walletStoreProvider.notifier).refresh(),
      if (kind == PaymentKind.plan)
        ref.read(subscriptionProvider.notifier).reload(),
    ]);
    if (!current()) return;
    if (reloaded.contains(false)) {
      // The money is taken; kept so Check again shows it. The server never credits one payment twice.
      _setStatus(kind, id, const ReloadFailed());
      return;
    }
    final isPack = kind == PaymentKind.pack;
    // The plan the user has now: an older checkout paid late only adds its month.
    final now = isPack ? null : ref.read(planProvider).tier;
    await _settle(kind, id, isPack ? CoinsAdded(pack!.coins) : PlanPaid(now!));
    if (current()) state = state.credited(tier: now);
  }

  // A final answer: forget the payment and say how it ended.
  Future<void> _settle(
    PaymentKind kind,
    String id,
    PaymentOutcome outcome,
  ) async {
    final userId = _userId;
    if (userId == null || !state.slot(kind).pendingIds.contains(id)) return;
    _statuses.remove(id);
    _set(kind, (s) {
      final left = [
        for (final other in s.pendingIds)
          if (other != id) other,
      ];
      final before = s.outcome;
      return s.copyWith(
        pendingIds: left,
        status: () => _status(left),
        outcome: () => switch ((before, outcome)) {
          // Every credited coin is announced.
          (CoinsAdded(:final coins), CoinsAdded(coins: final more)) =>
            CoinsAdded(coins + more),
          (Credited(), Unpaid()) => before,
          _ => outcome,
        },
        startFailure: () => left.isEmpty ? null : s.startFailure,
      );
    });
    await removePending(ref.read(preferencesProvider), userId, kind, id);
  }

  int _credits(PaymentKind kind) =>
      kind == PaymentKind.plan ? state.paidPlan?.count ?? 0 : state.packsPaid;

  // Opens a checkout. True when the confirm sheet can close. Older pending ones are looked up
  // first; `replace` starts another although one is still open, and keeps that one.
  Future<bool> start(Product product, {bool replace = false}) async {
    final kind = product.kind;
    final userId = _userId;
    // A second tap before the first is through.
    if (userId == null || !_starting.add(kind)) return false;
    final current = guard();
    final starting = _starting;
    _set(kind, (s) => s.copyWith(busy: true, startFailure: () => null));
    try {
      if (state.slot(kind).pendingIds.isNotEmpty) {
        final before = _credits(kind);
        await check(kind);
        if (!current()) return false;
        final slot = state.slot(kind);
        // One turned out paid: no second charge.
        if (_credits(kind) != before ||
            slot.pendingIds.any((id) => _statuses[id] is ReloadFailed)) {
          return true;
        }
        if (slot.pendingIds.isNotEmpty && !replace) {
          _set(
            kind,
            (s) => s.copyWith(startFailure: () => const StillPending()),
          );
          return false;
        }
      }
      return await _checkOut(product, userId, current);
    } finally {
      starting.remove(kind);
      if (current()) _set(kind, (s) => s.copyWith(busy: _busy(kind)));
    }
  }

  Future<bool> _checkOut(
    Product product,
    String userId,
    bool Function() current,
  ) async {
    final kind = product.kind;
    bool fail(String message) {
      _set(kind, (s) => s.copyWith(startFailure: () => NotStarted(message)));
      return false;
    }

    const notStarted = 'Could not start the payment. Try again.';
    final Checkout checkout;
    try {
      checkout = await ref
          .read(apiClientProvider)
          .startCheckout(product, await token());
    } catch (error) {
      debugPrint('Could not start a payment: ${error.runtimeType}');
      return current() && fail(userMessage(error, notStarted));
    }
    if (!current()) return false;
    final url = Uri.tryParse(checkout.checkoutUrl);
    if (url == null || !url.isScheme('https')) return fail(notStarted);
    // Stored before the browser opens: the app may be killed behind it.
    final saved = await addPending(
      ref.read(preferencesProvider),
      userId,
      kind,
      checkout.paymentId,
    );
    if (!current()) return false;
    if (!saved) return fail(notStarted);
    _set(kind, (s) {
      final ids = [...s.pendingIds, checkout.paymentId];
      return s.copyWith(
        pendingIds: ids,
        status: () => _status(ids),
        outcome: () => null,
      );
    });
    final opened = await openWebLink(
      ref.read(launcherProvider),
      checkout.checkoutUrl,
    );
    if (!current()) return false;
    if (!opened) _setStatus(kind, checkout.paymentId, const OpenFailed());
    return true;
  }

  // Drops an outcome that has been seen; pending payments stay.
  void dismiss(PaymentKind kind) {
    if (!ref.mounted) return;
    _set(
      kind,
      (s) => s.copyWith(outcome: () => null, startFailure: () => null),
    );
  }

  void clearStartFailure(PaymentKind kind) =>
      _set(kind, (s) => s.copyWith(startFailure: () => null));
}

final paymentsProvider = NotifierProvider<PaymentsNotifier, Payments>(
  PaymentsNotifier.new,
);

String paymentStatusText(PaymentKind kind, PaymentStatusNotice status) =>
    switch (status) {
      Waiting() => "Payment pending — we'll check again.",
      CheckFailed(:final message) => message,
      OpenFailed() =>
        'Could not open the payment page. Check again, or try once more.',
      ReloadFailed() =>
        kind == PaymentKind.plan
            ? 'Payment received — updating your plan failed. Try again.'
            : 'Payment received — adding coins failed. Try again.',
    };

String paymentOutcomeText(
  PaymentKind kind,
  PaymentOutcome outcome,
) => switch (outcome) {
  CoinsAdded(:final coins) => '+$coins coins added. Thank you!',
  PlanPaid(:final tier) => 'Payment received — you are on ${tier.label} now.',
  Unpaid(:final reason) => switch (reason) {
    UnpaidReason.failed => 'The payment failed. Please try again.',
    UnpaidReason.canceled => 'Payment canceled. You were not charged.',
    UnpaidReason.expired => 'The payment expired. Please try again.',
    UnpaidReason.unknownPayment => 'We could not find that payment.',
    UnpaidReason.unknownProduct =>
      'Payment received but the ${kind == PaymentKind.plan ? 'plan' : 'pack'} is unknown. Contact support.',
  },
};
