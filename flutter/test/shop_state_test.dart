import 'dart:async';
import 'dart:convert';

import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/logic/payments.dart';
import 'package:bamboo/logic/shop.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/state/payments.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/subscription.dart';
import 'package:bamboo/state/wallet.dart';
import 'package:bamboo/storage/preferences.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

const _planKey = 'bamboo.pendingPayments.v2.plan.$userId';
const _packKey = 'bamboo.pendingPayments.v2.pack.$userId';

Future<ProviderContainer> start(
  WidgetTester tester,
  FakeBackend backend, {
  Map<String, Object> preferences = const {},
}) async {
  stillMotion(tester);
  final container = await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: preferences,
  );
  await logIn(tester);
  return container;
}

// Lets the pauses between payment lookups pass.
Future<T> run<T>(WidgetTester tester, Future<T> future) async {
  var done = false;
  final result = future.whenComplete(() => done = true);
  for (var i = 0; i < 30 && !done; i++) {
    await tester.pump(const Duration(seconds: 1));
  }
  expect(done, isTrue);
  return result;
}

int count(FakeBackend backend, String call) =>
    backend.calls.where((c) => c == call).length;

void resume(WidgetTester tester) {
  for (final state in [
    AppLifecycleState.inactive,
    AppLifecycleState.hidden,
    AppLifecycleState.paused,
    AppLifecycleState.hidden,
    AppLifecycleState.inactive,
    AppLifecycleState.resumed,
  ]) {
    tester.binding.handleAppLifecycleStateChanged(state);
  }
}

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  group('api', () {
    test('reads checkouts and payments, and their errors', () async {
      final api = fakeApi(backend.handle);
      final checkout = await api.startCheckout(
        const PackProduct(CoinPack.medium),
        't',
      );
      expect(checkout.paymentId, 'tr_1');
      expect(checkout.checkoutUrl, 'https://pay.example/tr_1');
      expect(jsonDecode(backend.requests.last.body), {
        'pack': 'medium',
        'redirectUrl': 'bamboo://com.bamboo.flutter/shop',
      });
      await api.startCheckout(const PlanProduct(TierId.plus), 't');
      expect(jsonDecode(backend.requests.last.body), {
        'tier': 'plus',
        'redirectUrl': 'bamboo://com.bamboo.flutter/paywall',
      });
      final pack = await api.getPayment('tr_1', 't');
      expect(pack.status, PaymentStatus.open);
      expect(pack.pack, CoinPack.medium);
      expect(pack.tier, isNull);
      await expectLater(
        api.getPayment('nope', 't'),
        apiError('Unknown payment.', 404),
      );
      backend.on['GET /payments/tr_1'] = (_) async =>
          jsonResponse({'status': 'strange'});
      await expectLater(api.getPayment('tr_1', 't'), throwsA(isA<ApiError>()));
    });

    test('a spend is resent once with the same clientId', () async {
      var drops = 1;
      backend.on['POST /me/wallet/purchases'] = (request) async {
        if (drops-- > 0) throw http.ClientException('gone');
        return jsonResponse({'error': 'Not enough bamboo.'}, 400);
      };
      final api = fakeApi(backend.handle);
      await expectLater(
        api.buyItem(ShopItem.undo1, 'id-1', 't'),
        apiError('Not enough bamboo.', 400),
      );
      final ids = [
        for (final r in backend.requests)
          (jsonDecode(r.body) as Map)['clientId'],
      ];
      expect(ids, hasLength(2));
      expect(ids.first, ids.last);
      // A refusal is not resent.
      await expectLater(
        api.buyItem(ShopItem.undo1, 'id-2', 't'),
        throwsA(anything),
      );
      expect(backend.requests, hasLength(3));
    });
  });

  group('wallet', () {
    testWidgets('spends once, and keeps the balance when refused', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final wallet = container.read(walletStoreProvider.notifier);
      await wallet.buy(ShopItem.undo1);
      expect(container.read(walletProvider)!.bamboo, 25);
      expect(container.read(walletProvider)!.extraUndos, 1);
      await expectLater(
        wallet.buy(ShopItem.superLike3),
        apiError('Not enough bamboo.', 400),
      );
      expect(container.read(walletProvider)!.bamboo, 25);
    });

    testWidgets('the claim closes until its time, then opens again', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final wallet = container.read(walletStoreProvider.notifier);
      expect(container.read(walletProvider)!.canClaim, isTrue);
      await wallet.claimDaily();
      expect(container.read(walletProvider)!.bamboo, 35);
      expect(container.read(walletProvider)!.canClaim, isFalse);
      expect(container.read(walletProvider)!.nextDailyClaimAt, isNotNull);
      await expectLater(
        wallet.claimDaily(),
        apiError('You already claimed today. Come back tomorrow.', 409),
      );
    });

    testWidgets('an answer after logout changes nothing', (tester) async {
      final container = await start(tester, backend);
      final answer = Completer<http.Response>();
      backend.on['POST /me/wallet/daily'] = (_) => answer.future;
      final claim = container.read(walletStoreProvider.notifier).claimDaily();
      await tester.pump();
      await container.read(sessionProvider.notifier).logOut();
      await tester.pumpAndSettle();
      answer.complete(jsonResponse({'bamboo': 999}));
      await claim.catchError((_) {});
      await tester.pumpAndSettle();
      expect(container.read(walletProvider), isNull);
    });

    testWidgets('an upgrade lifts the daily limits', (tester) async {
      backend.likes = 50;
      final container = await start(tester, backend);
      expect(
        container.read(planProvider).blockedPerk(SwipeDirection.like),
        Perk.likes,
      );
      final payments = container.read(paymentsProvider.notifier);
      expect(
        await run(tester, payments.start(const PlanProduct(TierId.plus))),
        isTrue,
      );
      backend.payments['tr_1']!['status'] = 'paid';
      await run(tester, payments.check(PaymentKind.plan));
      await tester.pumpAndSettle();
      expect(
        container.read(planProvider).blockedPerk(SwipeDirection.like),
        isNull,
      );
      expect(container.read(walletProvider)!.bamboo, 80);
      // Bought away from the paywall, so it is a notice.
      expect(
        find.text('Payment received — you are on Bamboo+ now.'),
        findsOneWidget,
      );
    });

    testWidgets('an older checkout paid late names the plan I really have', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      await run(tester, payments.start(const PlanProduct(TierId.plus)));
      await run(
        tester,
        payments.start(const PlanProduct(TierId.premium), replace: true),
      );
      backend.payments['tr_2']!['status'] = 'paid';
      await run(tester, payments.check(PaymentKind.plan));
      backend.payments['tr_1']!['status'] = 'paid';
      await run(tester, payments.check(PaymentKind.plan));
      await tester.pumpAndSettle();
      expect(container.read(planProvider).tier, TierId.premium);
      expect(container.read(paymentsProvider).paidPlan!.tier, TierId.premium);
    });
  });

  group('payments', () {
    Future<PaymentsNotifier> pay(
      WidgetTester tester,
      ProviderContainer container, [
      Product product = const PackProduct(CoinPack.small),
    ]) async {
      final payments = container.read(paymentsProvider.notifier);
      expect(await run(tester, payments.start(product)), isTrue);
      return payments;
    }

    PaymentSlot pack(ProviderContainer c) => c.read(paymentsProvider).pack;
    String stored(ProviderContainer c, [String key = _packKey]) =>
        c.read(preferencesProvider)!.getStringList(key)?.join(',') ?? '';

    testWidgets('is saved before the browser opens', (tester) async {
      final container = await start(tester, backend);
      String? atLaunch;
      linkOpener = (link) async {
        openedLinks.add(link);
        atLaunch = stored(container);
        return true;
      };
      await pay(tester, container);
      expect(openedLinks.single.toString(), 'https://pay.example/tr_1');
      expect(atLaunch, contains('tr_1'));
      expect(pack(container).status, isA<Waiting>());
    });

    for (final status in ['failed', 'canceled', 'expired']) {
      testWidgets('$status clears it and says so', (tester) async {
        final container = await start(tester, backend);
        final payments = await pay(tester, container);
        backend.payments['tr_1']!['status'] = status;
        await run(tester, payments.check(PaymentKind.pack));
        expect((pack(container).outcome! as Unpaid).reason.name, status);
        expect(pack(container).pendingIds, isEmpty);
        expect(stored(container), isEmpty);
        expect(container.read(walletProvider)!.coins, 7);
      });
    }

    testWidgets('open is asked four times and stays pending', (tester) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      await run(tester, payments.check(PaymentKind.pack));
      expect(count(backend, 'GET /payments/tr_1'), 4);
      expect(pack(container).pendingIds, ['tr_1']);
      expect(stored(container), isNotEmpty);

      backend.payments['tr_1']!['status'] = 'paid';
      await run(tester, payments.check(PaymentKind.pack));
      expect(container.read(walletProvider)!.coins, 67);
      expect((pack(container).outcome! as CoinsAdded).coins, 60);
      expect(container.read(paymentsProvider).packsPaid, 1);
      expect(stored(container), isEmpty);
    });

    testWidgets('a failed lookup keeps it', (tester) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      backend.on['GET /payments/tr_1'] = (_) async =>
          jsonResponse({'error': 'Could not check the payment.'}, 502);
      await run(tester, payments.check(PaymentKind.pack));
      expect(
        (pack(container).status! as CheckFailed).message,
        'Could not check the payment.',
      );
      expect(pack(container).pendingIds, ['tr_1']);
      expect(stored(container), isNotEmpty);
    });

    testWidgets('paid but not reloaded is kept until the wallet is read', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      backend.payments['tr_1']!['status'] = 'paid';
      backend.on['GET /me/wallet'] = (_) async =>
          jsonResponse({'error': 'Down.'}, 500);
      await run(tester, payments.check(PaymentKind.pack));
      expect(pack(container).status, isA<ReloadFailed>());
      expect(stored(container), isNotEmpty);
      backend.on.remove('GET /me/wallet');
      await run(tester, payments.check(PaymentKind.pack));
      expect(pack(container).outcome, isA<CoinsAdded>());
      expect(container.read(walletProvider)!.coins, 67);
      expect(stored(container), isEmpty);
    });

    for (final throws in [false, true]) {
      testWidgets('a browser that ${throws ? 'throws' : 'refuses'} is shown', (
        tester,
      ) async {
        final container = await start(tester, backend);
        linkOpener = (_) async =>
            throws ? throw StateError('no browser') : false;
        await pay(tester, container);
        expect(pack(container).status, isA<OpenFailed>());
        expect(pack(container).pendingIds, ['tr_1']);
        expect(stored(container), isNotEmpty);
      });
    }

    testWidgets('only an https checkout is opened', (tester) async {
      final container = await start(tester, backend);
      backend.on['POST /payments'] = (_) async => jsonResponse({
        'paymentId': 'tr_9',
        'checkoutUrl': 'http://pay.example/tr_9',
      }, 201);
      final payments = container.read(paymentsProvider.notifier);
      expect(
        await run(tester, payments.start(const PackProduct(CoinPack.small))),
        isFalse,
      );
      expect(openedLinks, isEmpty);
      expect(pack(container).startFailure, isA<NotStarted>());
      expect(stored(container), isEmpty);
    });

    testWidgets('a double tap starts one checkout', (tester) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      const product = PackProduct(CoinPack.small);
      final results = await run(
        tester,
        Future.wait([payments.start(product), payments.start(product)]),
      );
      expect(results, [true, false]);
      expect(count(backend, 'POST /payments'), 1);
    });

    testWidgets('an open one is not replaced without asking', (tester) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      const product = PackProduct(CoinPack.large);
      expect(await run(tester, payments.start(product)), isFalse);
      expect(pack(container).startFailure, isA<StillPending>());
      expect(count(backend, 'POST /payments'), 1);
      expect(await run(tester, payments.start(product, replace: true)), isTrue);
      expect(pack(container).pendingIds, ['tr_1', 'tr_2']);
    });

    testWidgets('one that turned out paid is not charged again', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      backend.payments['tr_1']!['status'] = 'paid';
      expect(
        await run(tester, payments.start(const PackProduct(CoinPack.small))),
        isTrue,
      );
      expect(count(backend, 'POST /payments'), 1);
      expect(container.read(walletProvider)!.coins, 67);
    });

    testWidgets('a plan and a pack wait side by side', (tester) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      await pay(tester, container, const PlanProduct(TierId.premium));
      expect(stored(container), contains('tr_1'));
      expect(stored(container, _planKey), contains('tr_2'));
      backend.payments['tr_1']!['status'] = 'paid';
      backend.payments['tr_2']!['status'] = 'canceled';
      await run(tester, payments.checkAll());
      expect(pack(container).outcome, isA<CoinsAdded>());
      expect(
        (container.read(paymentsProvider).plan.outcome! as Unpaid).reason,
        UnpaidReason.canceled,
      );
    });

    testWidgets('a stored one is checked on start-up', (tester) async {
      backend.payments['tr_1'] = {'status': 'paid', 'pack': 'medium'};
      final container = await start(
        tester,
        backend,
        preferences: {
          _packKey: <String>['tr_1'],
        },
      );
      await tester.pumpAndSettle();
      expect(container.read(walletProvider)!.coins, 207);
      expect(stored(container), isEmpty);
    });

    testWidgets('resume and the return link handle it once', (tester) async {
      final container = await start(tester, backend);
      await pay(tester, container);
      backend.payments['tr_1']!['status'] = 'paid';
      resume(tester);
      await tester.binding.handlePushRoute('bamboo://com.bamboo.flutter/shop');
      await tester.pumpAndSettle();
      expect(count(backend, 'GET /payments/tr_1'), 1);
      expect(container.read(paymentsProvider).packsPaid, 1);
      container.read(routerProvider).go(Routes.shop);
      await tester.pumpAndSettle();
      expect(find.text('+60 coins added. Thank you!'), findsOneWidget);
    });

    testWidgets('resume alone checks it', (tester) async {
      final container = await start(tester, backend);
      await pay(tester, container);
      backend.payments['tr_1']!['status'] = 'paid';
      resume(tester);
      await tester.pumpAndSettle();
      expect(container.read(walletProvider)!.coins, 67);
    });

    testWidgets('settling after logout changes nothing', (tester) async {
      final container = await start(tester, backend);
      final payments = await pay(tester, container);
      final answer = Completer<http.Response>();
      backend.on['GET /payments/tr_1'] = (_) => answer.future;
      final check = payments.check(PaymentKind.pack);
      await tester.pump();
      await container.read(sessionProvider.notifier).logOut();
      await tester.pumpAndSettle();
      final walletReads = count(backend, 'GET /me/wallet');
      answer.complete(jsonResponse({'status': 'paid', 'pack': 'small'}));
      await run(tester, check);
      expect(container.read(paymentsProvider).packsPaid, 0);
      expect(pack(container).pendingIds, isEmpty);
      expect(count(backend, 'GET /me/wallet'), walletReads);
      // Kept for that user's next sign-in.
      expect(stored(container), isNotEmpty);
    });

    testWidgets("another user's payment is not touched", (tester) async {
      const other = 'bamboo.pendingPayments.v2.pack.auth0|someone-else';
      final container = await start(
        tester,
        backend,
        preferences: {
          other: <String>['tr_7'],
        },
      );
      await tester.pumpAndSettle();
      expect(count(backend, 'GET /payments/tr_7'), 0);
      expect(pack(container).pendingIds, isEmpty);
      expect(stored(container, other), isNotEmpty);
    });
  });
}
