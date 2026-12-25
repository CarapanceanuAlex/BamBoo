import 'dart:async';

import 'package:bamboo/router.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bamboo_flight.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:bamboo/widgets/button.dart';
import 'package:bamboo/widgets/currency_burst.dart';
import 'package:bamboo/widgets/decor.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:bamboo/widgets/shine.dart';
import 'package:bamboo/widgets/swipe_burst.dart';
import 'package:bamboo/widgets/text_link.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);
Finder button(String label) => find.widgetWithText(Button, label);

// Motion can loop, so frames are pumped for a while instead of settling.
Future<void> frames(WidgetTester tester, [int count = 20]) async {
  for (var i = 0; i < count; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> tapShown(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await frames(tester);
  await tester.tap(finder);
  await frames(tester);
}

Future<ProviderContainer> open(
  WidgetTester tester,
  FakeBackend backend, {
  required String at,
  String theme = 'light',
  bool large = false,
  Size? size,
  bool still = true,
}) async {
  if (still) stillMotion(tester);
  final container = await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: appearance(theme: theme, large: large),
  );
  if (size != null) tester.view.physicalSize = size;
  await logIn(tester);
  container.read(routerProvider).go(Routes.discover);
  if (at == Routes.shop) {
    container.read(routerProvider).go(at);
  } else {
    unawaited(container.read(routerProvider).push(at));
  }
  await frames(tester);
  return container;
}

// Swipes a perk pager to its last page with the Next link.
Future<int> toLastPage(WidgetTester tester) async {
  var pages = 1;
  while (control('Next').evaluate().isNotEmpty) {
    await tester.tap(control('Next'));
    await frames(tester, 12);
    expect(tester.takeException(), isNull);
    pages++;
  }
  return pages;
}

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  for (final theme in ['light', 'dark']) {
    for (final large in [false, true]) {
      final name = '($theme, large: $large)';
      final size = large ? const Size(320, 568) : null;

      void applied(WidgetTester tester, Finder finder) {
        final context = tester.element(finder.first);
        expect(Theme.of(context).brightness.name, theme);
        expect(context.metrics.uiScale, large ? 1.25 : 0.875);
        if (large) expect(tester.view.physicalSize, const Size(320, 568));
      }

      testWidgets('shop $name', (tester) async {
        backend.wallet
          ..['coins'] = 500
          ..['lanterns'] = 1
          ..['flutes'] = 1;
        await open(
          tester,
          backend,
          at: Routes.shop,
          theme: theme,
          large: large,
          size: size,
        );
        applied(tester, find.text('Bamboo Market'));
        expect(tester.takeException(), isNull);
        for (final label in [
          'Claim 5 bamboo',
          'Get 50 bamboo for 10 coins',
          'Get 220 bamboo for 40 coins',
          'Get Lantern for 30 coins',
          'Get Flute for 60 coins',
          'Buy 1 extra undo for 5 bamboo',
          'Buy 60 coins for €1.99',
          'Buy 500 coins for €9.99',
          'Light a lantern',
          'Play the flute',
          'Get Bamboo+',
          'Get Bamboo Premium',
        ]) {
          await tester.ensureVisible(control(label));
          await tester.pump();
          expect(
            tester.getSize(control(label)).height,
            greaterThanOrEqualTo(44),
            reason: label,
          );
          expect(tester.takeException(), isNull, reason: label);
        }
      });

      testWidgets('paywall $name', (tester) async {
        await open(
          tester,
          backend,
          at: Routes.paywallPage(welcome: true),
          theme: theme,
          large: large,
          size: size,
        );
        applied(tester, find.text('Go further'));
        expect(control('Maybe later'), findsOneWidget);
        expect(find.text('Included with Bamboo+'), findsOneWidget);
        await tapShown(tester, button('Continue'));
        expect(find.text('Get Bamboo+?'), findsOneWidget);
        expect(
          find.text(
            'Bamboo+ costs €4.99/month. You pay the first month on the Mollie test page; no real card is needed.',
          ),
          findsOneWidget,
        );
        expect(tester.takeException(), isNull);
      });

      testWidgets('payment success $name', (tester) async {
        backend.tier = 'premium';
        backend.renewsAt = '2027-01-24T12:00:00Z';
        await open(
          tester,
          backend,
          at: '${Routes.paymentSuccess}?tier=premium',
          theme: theme,
          large: large,
          size: size,
        );
        applied(tester, find.text('Welcome to Bamboo Premium'));
        expect(tester.takeException(), isNull);
        // Welcome, nine perks, finale.
        expect(await toLastPage(tester), 11);
        expect(find.text('Next renewal: 24 January 2027'), findsOneWidget);
        await tapShown(tester, button('Start swiping'));
        expect(find.byType(BottomNav), findsOneWidget);
        expect(find.text('Ann, 25'), findsOneWidget);
      });

      testWidgets('downgrade $name', (tester) async {
        backend.tier = 'plus';
        await open(
          tester,
          backend,
          at: Routes.downgrade,
          theme: theme,
          large: large,
          size: size,
        );
        applied(tester, find.text('Are you sure you want to leave us?'));
        expect(tester.takeException(), isNull);
        expect(await toLastPage(tester), greaterThan(3));
        await tapShown(tester, find.text('Switch to Free'));
        expect(backend.tier, 'free');
        expect(find.text('Are you sure you want to leave us?'), findsNothing);
        expect(tester.takeException(), isNull);
      });
    }
  }

  testWidgets('a refused claim is shown, and one tap claims once', (
    tester,
  ) async {
    backend.on['POST /me/wallet/daily'] = (_) async => jsonResponse({
      'error': 'You already claimed today. Come back tomorrow.',
    }, 409);
    await open(tester, backend, at: Routes.shop);
    await tapShown(tester, control('Claim 5 bamboo'));
    expect(
      find.text('You already claimed today. Come back tomorrow.'),
      findsOneWidget,
    );
    final answer = Completer<http.Response>();
    backend.on['POST /me/wallet/daily'] = (_) => answer.future;
    await tester.tap(control('Claim 5 bamboo'));
    await tester.tap(control('Claim 5 bamboo'));
    await tester.tap(
      control('Buy 1 extra undo for 5 bamboo'),
      warnIfMissed: false,
    );
    await frames(tester);
    expect(
      backend.calls.where((c) => c.startsWith('POST /me/wallet')),
      hasLength(2),
    );
    answer.complete(jsonResponse({'error': 'Down.'}, 500));
    await frames(tester);
    expect(find.text('Down.'), findsOneWidget);
  });

  testWidgets('the shop loads, fails and retries', (tester) async {
    backend.on['GET /me/wallet'] = (_) async =>
        jsonResponse({'error': 'Down.'}, 500);
    await open(tester, backend, at: Routes.shop);
    expect(find.text('Could not load your bamboo.'), findsOneWidget);
    backend.on.remove('GET /me/wallet');
    await tapShown(tester, find.text('Try again'));
    expect(find.text('Bamboo Market'), findsOneWidget);
  });

  testWidgets('claiming with motion flies bundles and settles the counter', (
    tester,
  ) async {
    await open(tester, backend, at: Routes.shop, still: false);
    expect(find.byType(Shine), findsWidgets);
    await tester.ensureVisible(control('Claim 5 bamboo'));
    await tester.pump();
    await tester.tap(control('Claim 5 bamboo'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    final flight = find.descendant(
      of: find.byType(BambooFlight),
      matching: find.byType(CurrencyIcon),
    );
    final flying = flight.evaluate().length;
    await frames(tester);
    expect(flight.evaluate().length, lessThan(flying));
    expect(find.text('35'), findsWidgets);
    expect(find.textContaining('You claimed today'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('spending with motion floats the amount away', (tester) async {
    await open(tester, backend, at: Routes.shop, still: false);
    await tester.ensureVisible(control('Buy 1 extra undo for 5 bamboo'));
    await tester.pump();
    await tester.tap(control('Buy 1 extra undo for 5 bamboo'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    expect(find.text('−5'), findsOneWidget);
    await frames(tester);
    expect(find.text('25'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  Finder burstIcons() => find.descendant(
    of: find.byType(CurrencyBurst),
    matching: find.byWidgetPredicate(
      (w) => w is CurrencyIcon && w.kind == CurrencyKind.lantern,
    ),
  );

  for (final still in [false, true]) {
    testWidgets('an exchange bursts, reduced motion: $still', (tester) async {
      backend.wallet['coins'] = 30;
      await open(tester, backend, at: Routes.shop, still: still);
      final before = burstIcons().evaluate().length;
      await tester.ensureVisible(control('Get Lantern for 30 coins'));
      await tester.pump();
      await tester.tap(control('Get Lantern for 30 coins'));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      expect(
        burstIcons().evaluate().length - before,
        still ? lessThan(3) : greaterThan(10),
      );
      await frames(tester, 40);
      expect(burstIcons().evaluate().length, lessThan(before + 3));
    });
  }

  testWidgets('reduced motion has no shine, and nothing keeps ticking', (
    tester,
  ) async {
    await open(tester, backend, at: Routes.shop);
    expect(find.text('Claim 5 bamboo'), findsOneWidget);
    await tester.pumpAndSettle();
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('looping art stops when the Shop is left', (tester) async {
    final container = await open(
      tester,
      backend,
      at: Routes.shop,
      still: false,
    );
    expect(tester.binding.hasScheduledFrame, isTrue);
    container.read(routerProvider).go(Routes.account);
    await tester.pumpAndSettle();
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('a pack is bought on the test page and credited on return', (
    tester,
  ) async {
    await open(tester, backend, at: Routes.shop);
    await tapShown(tester, control('Buy 60 coins for €1.99'));
    expect(find.text('Get 60 coins?'), findsOneWidget);
    await tapShown(tester, button('Pay with Mollie (test)'));
    expect(find.text('Get 60 coins?'), findsNothing);
    expect(find.text("Payment pending — we'll check again."), findsOneWidget);
    expect(openedLinks.single.toString(), 'https://pay.example/tr_1');
    backend.payments['tr_1']!['status'] = 'paid';
    await tapShown(tester, button('Check again'));
    expect(find.text('+60 coins added. Thank you!'), findsOneWidget);
    expect(button('Check again'), findsNothing);
  });

  testWidgets('the sheet shows a refusal, then offers a new payment', (
    tester,
  ) async {
    await open(tester, backend, at: Routes.shop);
    backend.on['POST /payments'] = (_) async =>
        jsonResponse({'error': 'Could not start the payment.'}, 502);
    await tapShown(tester, control('Buy 60 coins for €1.99'));
    await tapShown(tester, button('Pay with Mollie (test)'));
    expect(find.text('Could not start the payment.'), findsOneWidget);
    backend.on.remove('POST /payments');
    await tapShown(tester, button('Pay with Mollie (test)'));
    await tapShown(tester, control('Buy 60 coins for €1.99'));
    await tapShown(tester, button('Pay with Mollie (test)'));
    // The open one is looked up four times first.
    await frames(tester, 60);
    expect(find.textContaining('still pending'), findsOneWidget);
    await tapShown(tester, button('Start a new payment'));
    await frames(tester, 60);
    expect(openedLinks, hasLength(2));
    expect(find.text('Get 60 coins?'), findsNothing);
  });

  testWidgets('a paid plan opens the welcome pages over the paywall', (
    tester,
  ) async {
    await open(
      tester,
      backend,
      at: Routes.paywallPage(plan: null),
      still: false,
    );
    await tapShown(tester, button('Continue'));
    await tapShown(tester, button('Pay with Mollie (test)'));
    backend.payments['tr_1']!['status'] = 'paid';
    await tester.binding.handlePushRoute('bamboo://com.bamboo.flutter/paywall');
    await frames(tester, 30);
    expect(find.text('Welcome to Bamboo+'), findsOneWidget);
    expect(find.byType(SwipeBursts), findsOneWidget);
    expect(tester.takeException(), isNull);
    // Back skips the paywall.
    await tester.binding.handlePopRoute();
    await frames(tester);
    expect(find.text('Go further'), findsNothing);
    expect(find.text('Ann, 25'), findsOneWidget);
  });

  testWidgets('a canceled plan is said, and leaving the paywall clears it', (
    tester,
  ) async {
    final container = await open(tester, backend, at: Routes.paywall);
    await tapShown(tester, button('Continue'));
    await tapShown(tester, button('Pay with Mollie (test)'));
    backend.payments['tr_1']!['status'] = 'canceled';
    await tester.binding.handlePushRoute('bamboo://com.bamboo.flutter/paywall');
    await frames(tester, 30);
    expect(
      find.text('Payment canceled. You were not charged.'),
      findsOneWidget,
    );
    await tester.binding.handlePopRoute();
    await frames(tester);
    unawaited(container.read(routerProvider).push(Routes.paywall));
    await frames(tester);
    expect(find.text('Go further'), findsOneWidget);
    expect(find.textContaining('Payment canceled'), findsNothing);
  });

  testWidgets('a perk preselects its plan and extras go to the Shop', (
    tester,
  ) async {
    await open(tester, backend, at: '${Routes.paywall}?perk=boost');
    expect(find.text('Included with Bamboo Premium'), findsOneWidget);
    await tapShown(tester, control('Free, Free, current plan'));
    expect(find.text('Included with Free'), findsOneWidget);
    expect(tester.widget<Button>(button('Your current plan')).disabled, isTrue);
  });

  testWidgets('super-likes offer the Shop', (tester) async {
    await open(tester, backend, at: '${Routes.paywall}?perk=superLikes');
    await tapShown(tester, button('Or get extras with bamboo in the Shop'));
    expect(find.text('Bamboo Market'), findsOneWidget);
  });

  testWidgets('success without that plan goes to Discover', (tester) async {
    await open(tester, backend, at: '${Routes.paymentSuccess}?tier=plus');
    expect(find.text('Ann, 25'), findsOneWidget);
    expect(find.textContaining('Welcome to'), findsNothing);
  });

  testWidgets('downgrade on Free goes to the Shop', (tester) async {
    await open(tester, backend, at: Routes.downgrade);
    expect(find.text('Bamboo Market'), findsOneWidget);
  });

  testWidgets('a failed cancel says why and keeps the plan', (tester) async {
    backend
      ..tier = 'plus'
      ..on['DELETE /me/subscription'] = (_) async =>
          jsonResponse({'error': 'Could not cancel.'}, 500);
    await open(tester, backend, at: Routes.downgrade);
    await toLastPage(tester);
    await tapShown(tester, find.text('Switch to Free'));
    expect(find.text('Could not cancel.'), findsOneWidget);
    expect(find.text("We'll miss you"), findsOneWidget);
  });

  testWidgets('boost starts once and counts down', (tester) async {
    backend.tier = 'premium';
    final container = await open(tester, backend, at: Routes.shop);
    container.read(routerProvider).go(Routes.account);
    await frames(tester);
    await tapShown(tester, button('Boost now'));
    expect(find.textContaining('You are shown first'), findsOneWidget);
    expect(backend.calls.where((c) => c == 'POST /me/boost'), hasLength(1));
  });

  testWidgets('a refused boost is shown', (tester) async {
    backend
      ..tier = 'premium'
      ..on['POST /me/boost'] = (_) async => jsonResponse({
        'error': 'Your next boost is not ready yet.',
        'code': 'limit_reached',
        'perk': 'boost',
      }, 429);
    final container = await open(tester, backend, at: Routes.shop);
    container.read(routerProvider).go(Routes.account);
    await frames(tester);
    await tapShown(tester, button('Boost now'));
    expect(find.text('Your next boost is not ready yet.'), findsOneWidget);
  });

  testWidgets('a lantern lights and a flute plays', (tester) async {
    backend.wallet
      ..['lanterns'] = 1
      ..['flutes'] = 1;
    await open(tester, backend, at: Routes.shop);
    await tapShown(tester, button('Light a lantern'));
    expect(find.textContaining('Lit: you are shown first'), findsOneWidget);
    expect(find.text('Lanterns: 0'), findsWidgets);
    await tapShown(tester, button('Play the flute'));
    expect(find.textContaining('Playing: you can see'), findsOneWidget);
    expect(tester.widget<Button>(button('Playing')).disabled, isTrue);
  });

  testWidgets('credit links open the author and say when they cannot', (
    tester,
  ) async {
    backend.tier = 'plus';
    await open(tester, backend, at: Routes.downgrade);
    final links = find.byType(TextLink).hitTestable();
    expect(links, findsNWidgets(2));
    expect(tester.getSize(links.first).height, greaterThanOrEqualTo(44));
    await tester.tap(find.text('Unsplash').hitTestable());
    await frames(tester);
    expect(openedLinks.single.host, 'unsplash.com');
    linkOpener = (_) async => false;
    await tester.tap(find.text('Unsplash').hitTestable());
    await frames(tester);
    expect(find.text('Could not open the link.'), findsOneWidget);
  });
}
