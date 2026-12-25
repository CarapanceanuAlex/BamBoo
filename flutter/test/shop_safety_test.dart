// Money and links: nothing paid for is forgotten or charged twice, and no link moves the app.
import 'dart:async';
import 'dart:convert';

import 'package:bamboo/logic/payments.dart';
import 'package:bamboo/logic/shop.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/state/payments.dart';
import 'package:bamboo/state/subscription.dart';
import 'package:bamboo/state/wallet.dart';
import 'package:bamboo/storage/preferences.dart';
import 'package:bamboo/widgets/checkout.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

const _packs = 'bamboo.pendingPayments.v2.pack.$userId';
const _plans = 'bamboo.pendingPayments.v2.plan.$userId';
const _small = PackProduct(CoinPack.small);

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
  for (var i = 0; i < 40 && !done; i++) {
    await tester.pump(const Duration(seconds: 1));
  }
  expect(done, isTrue);
  return result;
}

Future<void> go(
  WidgetTester tester,
  ProviderContainer container,
  String location,
) async {
  unawaited(container.read(routerProvider).push(location));
  await tester.pumpAndSettle();
}

List<String> stored(ProviderContainer c, [String key = _packs]) =>
    c.read(preferencesProvider)!.getStringList(key) ?? [];

int count(FakeBackend backend, String call) =>
    backend.calls.where((c) => c == call).length;

// Flutter's own observers run before any of the app's and decode a pushed link; on a malformed one
// they report it and go on. Only that is let through.
Future<void> open(WidgetTester tester, String link) async {
  final report = FlutterError.onError;
  FlutterError.onError = (details) {
    if (details.exception is! FormatException) report!(details);
  };
  await tester.binding.handlePushRoute(link);
  FlutterError.onError = report;
  await tester.pumpAndSettle();
}

http.Response walletAnswer(FakeBackend backend, int bamboo) => jsonResponse({
  ...backend.wallet,
  'bamboo': bamboo,
  'likesUnlockedUntil': null,
  'nextDailyClaimAt': null,
});

List<Object?> clientIds(FakeBackend backend, String call) => [
  for (final (i, sent) in backend.calls.indexed)
    if (sent == call) (jsonDecode(backend.requests[i].body) as Map)['clientId'],
];

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  group('a payment is never forgotten', () {
    testWidgets('a stored one is looked up however old it is', (tester) async {
      backend.payments['tr_1'] = {'status': 'paid', 'pack': 'medium'};
      final container = await start(
        tester,
        backend,
        preferences: {
          _packs: <String>['tr_1'],
        },
      );
      await tester.pumpAndSettle();
      expect(container.read(walletProvider)!.coins, 207);
      expect(stored(container), isEmpty);
    });

    for (final (name, status) in [('open', 200), ('unreachable', 502)]) {
      testWidgets('$name keeps it', (tester) async {
        backend.payments['tr_1'] = {'status': 'open', 'pack': 'small'};
        if (status != 200) {
          backend.on['GET /payments/tr_1'] = (_) async =>
              jsonResponse({'error': 'Could not check the payment.'}, status);
        }
        final container = await start(
          tester,
          backend,
          preferences: {
            _packs: <String>['tr_1'],
          },
        );
        await tester.pump(const Duration(seconds: 10));
        expect(stored(container), ['tr_1']);
      });
    }

    testWidgets('an unknown one is dropped and said', (tester) async {
      final container = await start(
        tester,
        backend,
        preferences: {
          _packs: <String>['tr_404'],
        },
      );
      await go(tester, container, Routes.shop);
      expect(stored(container), isEmpty);
      expect(find.text('We could not find that payment.'), findsOneWidget);
    });
  });

  group('several checkouts', () {
    testWidgets('a new one keeps the old one, and both are credited', (
      tester,
    ) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      expect(await run(tester, payments.start(_small)), isTrue);
      expect(await run(tester, payments.start(_small, replace: true)), isTrue);
      expect(stored(container), ['tr_1', 'tr_2']);
      backend.payments['tr_1']!['status'] = 'paid';
      await run(tester, payments.check(PaymentKind.pack));
      expect(container.read(walletProvider)!.coins, 67);
      expect(stored(container), ['tr_2']);
      backend.payments['tr_2']!['status'] = 'paid';
      await run(tester, payments.checkAll());
      expect(container.read(walletProvider)!.coins, 127);
      expect(stored(container), isEmpty);
      await go(tester, container, Routes.shop);
      expect(find.text('+120 coins added. Thank you!'), findsOneWidget);
    });

    testWidgets('a canceled one does not hide a paid one', (tester) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      await run(tester, payments.start(_small));
      await run(tester, payments.start(_small, replace: true));
      backend.payments['tr_1']!['status'] = 'paid';
      backend.payments['tr_2']!['status'] = 'canceled';
      await run(tester, payments.checkAll());
      await go(tester, container, Routes.shop);
      expect(find.text('+60 coins added. Thank you!'), findsOneWidget);
    });

    testWidgets('a new one is not opened over a paid one', (tester) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      await run(tester, payments.start(_small));
      backend.payments['tr_1']!['status'] = 'paid';
      expect(await run(tester, payments.start(_small, replace: true)), isTrue);
      expect(count(backend, 'POST /payments'), 1);
      expect(container.read(walletProvider)!.coins, 67);
    });

    testWidgets('nor over one paid but not reloaded', (tester) async {
      final container = await start(tester, backend);
      final payments = container.read(paymentsProvider.notifier);
      await run(tester, payments.start(_small));
      backend.payments['tr_1']!['status'] = 'paid';
      backend.on['GET /me/wallet'] = (_) async =>
          jsonResponse({'error': 'Down.'}, 500);
      await run(tester, payments.start(_small, replace: true));
      expect(count(backend, 'POST /payments'), 1);
      expect(stored(container), ['tr_1']);
    });
  });

  group('a link never navigates', () {
    const links = [
      'bamboo://com.bamboo.flutter/shop',
      'bamboo://com.bamboo.flutter/paywall?perk=%ff',
      'bamboo://com.bamboo.flutter/payment-success?tier=plus',
      'bamboo://com.bamboo.flutter/downgrade',
      'bamboo://com.bamboo.flutter/chat/%ff',
      'bamboo://com.bamboo.flutter/no/such/page',
      'bamboo://evil.example/account',
      '/payment-success?tier=plus',
      '/chat/%ff',
    ];
    String location(ProviderContainer c) => c
        .read(routerProvider)
        .routerDelegate
        .currentConfiguration
        .last
        .matchedLocation;

    for (final link in links) {
      testWidgets('warm, signed in: $link', (tester) async {
        final container = await start(tester, backend);
        await go(tester, container, Routes.preferences);
        await tester.enterText(find.byType(TextField).first, 'half typed');
        final before = location(container);
        await open(tester, link);
        expect(location(container), before);
        expect(find.text('half typed'), findsOneWidget);
        expect(tester.takeException(), isNull);
      });

      testWidgets('warm, signed out: $link', (tester) async {
        final container = await pumpApp(tester, api: fakeApi(backend.handle));
        await open(tester, link);
        expect(location(container), Routes.welcome);
        expect(find.text('Create account'), findsOneWidget);
        expect(backend.requests, isEmpty);
        expect(tester.takeException(), isNull);
      });

      for (final signedIn in [true, false]) {
        testWidgets('cold, signed in: $signedIn: $link', (tester) async {
          stillMotion(tester);
          tester.platformDispatcher.defaultRouteNameTestValue = link;
          addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
          final container = await pumpApp(
            tester,
            auth: FakeAuth(stored: signedIn ? userId : null),
            api: fakeApi(backend.handle),
          );
          expect(location(container), Routes.welcome);
          expect(find.text('Create account'), findsOneWidget);
          if (signedIn) {
            await logIn(tester);
            expect(location(container), Routes.discover);
          }
          expect(tester.takeException(), isNull);
        });
      }
    }

    testWidgets('it checks the pending payment', (tester) async {
      final container = await start(tester, backend);
      await run(
        tester,
        container.read(paymentsProvider.notifier).start(_small),
      );
      backend.payments['tr_1']!['status'] = 'paid';
      await tester.binding.handlePushRoute('bamboo://anything/at/all');
      await tester.pumpAndSettle();
      expect(container.read(walletProvider)!.coins, 67);
    });
  });

  group('an unclear spend keeps its clientId', () {
    const buy = 'POST /me/wallet/purchases';

    for (final (name, handler) in <(String, Handler)>[
      ('a dropped connection', (_) async => throw http.ClientException('x')),
      ('a server error', (_) async => jsonResponse({'error': 'Down.'}, 500)),
    ]) {
      testWidgets('after $name', (tester) async {
        final container = await start(tester, backend);
        final wallet = container.read(walletStoreProvider.notifier);
        final reads = count(backend, 'GET /me/wallet');
        backend.on[buy] = handler;
        await expectLater(wallet.buy(ShopItem.undo1), throwsA(anything));
        expect(count(backend, 'GET /me/wallet'), reads + 1);
        backend.on.remove(buy);
        await wallet.buy(ShopItem.undo1);
        expect(clientIds(backend, buy).toSet(), hasLength(1));
        // A clear answer ends it: the next one is a new purchase.
        await wallet.buy(ShopItem.undo1);
        expect(clientIds(backend, buy).toSet(), hasLength(2));
      });
    }

    testWidgets('not after a refusal, nor for another item', (tester) async {
      final container = await start(tester, backend);
      final wallet = container.read(walletStoreProvider.notifier);
      backend.on[buy] = (_) async =>
          jsonResponse({'error': 'Not enough bamboo.'}, 400);
      await expectLater(wallet.buy(ShopItem.undo1), throwsA(anything));
      await expectLater(wallet.buy(ShopItem.undo1), throwsA(anything));
      backend.on[buy] = (_) async => jsonResponse({'error': 'Down.'}, 500);
      await expectLater(wallet.buy(ShopItem.undo5), throwsA(anything));
      await expectLater(wallet.buy(ShopItem.superLike1), throwsA(anything));
      expect(clientIds(backend, buy).toSet(), hasLength(4));
    });

    testWidgets('for a lantern too', (tester) async {
      const light = 'POST /me/wallet/lantern';
      backend.wallet['lanterns'] = 2;
      final container = await start(tester, backend);
      final plan = container.read(subscriptionProvider.notifier);
      backend.on[light] = (_) async => jsonResponse({'error': 'Down.'}, 500);
      await expectLater(plan.lightLantern(), throwsA(anything));
      backend.on.remove(light);
      await plan.lightLantern();
      expect(clientIds(backend, light).toSet(), hasLength(1));
    });
  });

  group('a spend answer is never dropped', () {
    testWidgets('by a read that started after it', (tester) async {
      final container = await start(tester, backend);
      final wallet = container.read(walletStoreProvider.notifier);
      final answer = Completer<http.Response>();
      backend.on['POST /me/wallet/daily'] = (_) => answer.future;
      final claim = wallet.claimDaily();
      await tester.pump();
      await wallet.refresh();
      answer.complete(walletAnswer(backend, 35));
      await claim;
      expect(container.read(walletProvider)!.bamboo, 35);
    });

    testWidgets('and a read from before it ended is', (tester) async {
      final container = await start(tester, backend);
      final wallet = container.read(walletStoreProvider.notifier);
      final spend = Completer<http.Response>();
      final read = Completer<http.Response>();
      backend.on['POST /me/wallet/daily'] = (_) => spend.future;
      final claim = wallet.claimDaily();
      await tester.pump();
      backend.on['GET /me/wallet'] = (_) => read.future;
      final refresh = wallet.refresh();
      await tester.pump();
      spend.complete(walletAnswer(backend, 35));
      await claim;
      read.complete(walletAnswer(backend, 30));
      await refresh;
      expect(container.read(walletProvider)!.bamboo, 35);
    });

    testWidgets('the same for the plan', (tester) async {
      backend.tier = 'plus';
      final container = await start(tester, backend);
      final plan = container.read(subscriptionProvider.notifier);
      final answer = Completer<http.Response>();
      backend.on['DELETE /me/subscription'] = (_) => answer.future;
      final cancel = plan.cancelPlan();
      await tester.pump();
      await plan.refresh();
      backend.tier = 'free';
      answer.complete(
        jsonResponse({
          'tier': 'free',
          'renewsAt': null,
          'usage': {
            'likes': 0,
            'superLikes': 0,
            'undos': 0,
            'resetsAt': '2030-01-01T00:00:00Z',
          },
          'boost': backend.boost,
        }),
      );
      await cancel;
      expect(container.read(planProvider).tier, TierId.free);
    });
  });

  group('a paid plan does not cover what the user is doing', () {
    const paid = 'Payment received — you are on Bamboo+ now.';

    testWidgets('elsewhere it is a notice, also on Shop and plan pages', (
      tester,
    ) async {
      final container = await start(tester, backend);
      await run(
        tester,
        container
            .read(paymentsProvider.notifier)
            .start(const PlanProduct(TierId.plus)),
      );
      await go(tester, container, Routes.preferences);
      await tester.enterText(find.byType(TextField).first, 'half typed');
      backend.payments['tr_1']!['status'] = 'paid';
      await tester.binding.handlePushRoute('bamboo://x/y');
      await tester.pumpAndSettle();
      expect(find.textContaining('Welcome to'), findsNothing);
      expect(find.text('half typed'), findsOneWidget);
      expect(find.text(paid), findsOneWidget);
      for (final page in [Routes.subscription, Routes.shop]) {
        container.read(routerProvider).go(page);
        await tester.pumpAndSettle();
        expect(find.text(paid), findsOneWidget, reason: page);
      }
    });

    testWidgets('after the app was killed, and it can be closed', (
      tester,
    ) async {
      backend.payments['tr_1'] = {'status': 'paid', 'tier': 'plus'};
      await start(
        tester,
        backend,
        preferences: {
          _plans: <String>['tr_1'],
        },
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('Welcome to'), findsNothing);
      expect(find.text(paid), findsOneWidget);
      // A card over the page, not a wall in front of it.
      expect(tester.getSize(find.byType(NoticeCard)).height, lessThan(200));
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(find.text(paid), findsNothing);
    });

    testWidgets('over the paywall it is the welcome pages', (tester) async {
      final container = await start(tester, backend);
      await go(tester, container, Routes.paywall);
      await run(
        tester,
        container
            .read(paymentsProvider.notifier)
            .start(const PlanProduct(TierId.plus)),
      );
      backend.payments['tr_1']!['status'] = 'paid';
      await tester.binding.handlePushRoute('bamboo://x/y');
      await tester.pumpAndSettle();
      expect(find.text('Welcome to Bamboo+'), findsOneWidget);
      expect(find.text(paid), findsNothing);
    });
  });
}
