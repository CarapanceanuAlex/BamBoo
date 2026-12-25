import 'dart:async';

import 'package:bamboo/router.dart';
import 'package:bamboo/state/banners.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:bamboo/widgets/plan_paid_banner.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'support.dart';

const feed = 'GET /me/notifications';
const title = "It's a match! 🐼";

late FakeBackend backend;

GoRouter router(WidgetTester tester) =>
    GoRouter.of(tester.element(find.byType(Navigator).first));

String location(WidgetTester tester) =>
    router(tester).routerDelegate.currentConfiguration.last.matchedLocation;

int pages(WidgetTester tester) =>
    router(tester).routerDelegate.currentConfiguration.matches.length;

Future<void> start(
  WidgetTester tester, {
  bool motion = false,
  bool large = false,
  Map<String, Object> preferences = const {},
}) async {
  if (!motion) stillMotion(tester);
  await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: {
      ...appearance(large: large),
      ...preferences,
    },
  );
  await logIn(tester);
  if (large) {
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
  }
}

// The next poll brings a match with this panda.
Future<void> matchArrives(WidgetTester tester, [String panda = 'b']) async {
  backend.addMatch(panda);
  backend.addEvent('match', pandaId: panda, matchId: 'm-$panda');
  await tester.pump(const Duration(seconds: 15));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 300));
}

void main() {
  setUp(() => backend = FakeBackend());

  testWidgets('it shows for 4 seconds, then the next one', (tester) async {
    await start(tester);
    await matchArrives(tester);
    backend.addEvent('earnings', coins: 9);
    expect(find.text(title), findsOneWidget);
    await tester.pump(const Duration(seconds: 3));
    expect(find.text(title), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text(title), findsNothing);
    await tester.pump(const Duration(seconds: 15));
    await tester.pumpAndSettle();
    expect(find.text('+9 coins! 🪙'), findsOneWidget);
  });

  testWidgets('a tap opens the chat, once', (tester) async {
    await start(tester);
    await matchArrives(tester);
    await tester.tap(find.text(title));
    await tester.pumpAndSettle();
    expect(location(tester), '/chat/m-b');
    expect(find.text(title), findsNothing);
    final depth = pages(tester);
    backend.addEvent('match', pandaId: 'b', matchId: 'm-b');
    await tester.pump(const Duration(seconds: 15));
    await tester.pumpAndSettle();
    await tester.tap(find.text(title));
    await tester.pumpAndSettle();
    expect(pages(tester), depth);
    expect(find.text(title), findsNothing);
  });

  testWidgets('a drag up sends it away, a small one springs back', (
    tester,
  ) async {
    await start(tester);
    await matchArrives(tester);
    final at = tester.getTopLeft(find.text(title));
    await tester.timedDrag(
      find.text(title),
      const Offset(0, -25),
      const Duration(seconds: 1),
    );
    await tester.pumpAndSettle();
    expect(tester.getTopLeft(find.text(title)), at);
    await tester.drag(find.text(title), const Offset(0, -60));
    await tester.pumpAndSettle();
    expect(find.text(title), findsNothing);
    expect(location(tester), Routes.discover);
  });

  testWidgets('it slides in, but only fades under reduced motion', (
    tester,
  ) async {
    await start(tester, motion: true);
    backend.addEvent('superLike');
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    final text = find.text('Someone super-liked you ⭐');
    final early = tester.getTopLeft(text).dy;
    await tester.pump(const Duration(milliseconds: 300));
    expect(tester.getTopLeft(text).dy, greaterThan(early));
    final rest = tester.getTopLeft(text).dy;
    // iOS Reduce Motion: unlike Android's it does not also shorten the fade being looked at.
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(reduceMotion: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    backend.addEvent('superLike');
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    expect(tester.getTopLeft(text).dy, rest);
    double opacity() => tester
        .widget<Opacity>(
          find.ancestor(of: text, matching: find.byType(Opacity)).first,
        )
        .opacity;
    expect(opacity(), 0);
    await tester.pump(const Duration(milliseconds: 75));
    expect(opacity(), inExclusiveRange(0, 1));
    await tester.pumpAndSettle();
    expect(opacity(), 1);
  });

  testWidgets('a match without a match never drops a pushed page', (
    tester,
  ) async {
    await start(tester);
    unawaited(router(tester).push(Routes.editProfile));
    await tester.pumpAndSettle();
    backend.addEvent('match', pandaId: 'b');
    await tester.pump(const Duration(seconds: 15));
    await tester.pumpAndSettle();
    await tester.tap(find.text(title));
    await tester.pumpAndSettle();
    expect(location(tester), Routes.profileSetup);
    expect(find.text(title), findsNothing);
  });

  testWidgets('a tap goes back to the chat lower in the stack', (tester) async {
    await start(tester);
    await matchArrives(tester);
    await tester.tap(find.text(title));
    await tester.pumpAndSettle();
    final depth = pages(tester);
    unawaited(
      router(tester).push(Routes.profilePage('b', from: ProfileSource.chat)),
    );
    await tester.pumpAndSettle();
    backend.addEvent('match', pandaId: 'b', matchId: 'm-b');
    await tester.pump(const Duration(seconds: 15));
    await tester.pumpAndSettle();
    await tester.tap(find.text(title));
    await tester.pumpAndSettle();
    expect(location(tester), '/chat/m-b');
    expect(pages(tester), depth);
  });

  testWidgets('opening a chat drops its waiting message banners', (
    tester,
  ) async {
    backend
      ..addMatch('b')
      ..addMessage('m-b', 'old');
    await start(tester);
    await tester.pump(const Duration(seconds: 15));
    backend.addMessage('m-b', 'hello there');
    await tester.pump(const Duration(seconds: 15));
    await tester.pumpAndSettle(const Duration(milliseconds: 100));
    expect(find.text('hello there'), findsOneWidget);
    unawaited(router(tester).push(Routes.chat('m-b')));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(
      tester.element(find.byType(Navigator).first),
    );
    expect(container.read(bannersProvider), isEmpty);
  });

  testWidgets('screen readers can read and open it', (tester) async {
    final semantics = tester.ensureSemantics();
    await start(tester);
    await matchArrives(tester);
    final banner = find.semantics.byLabel(
      "$title. Ben likes you too. Say hi before the bamboo runs out!",
    );
    expect(banner, findsOne);
    tester.semantics.tap(banner);
    await tester.pumpAndSettle();
    expect(location(tester), '/chat/m-b');
    semantics.dispose();
  });

  testWidgets('a paused app asks for nothing, and at once on return', (
    tester,
  ) async {
    await start(tester);
    int reads() => backend.calls.where((c) => c == feed).length;
    void life(List<AppLifecycleState> states) {
      for (final state in states) {
        tester.binding.handleAppLifecycleStateChanged(state);
      }
    }

    life([
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
    ]);
    final before = reads();
    await tester.pump(const Duration(minutes: 1));
    expect(reads(), before);
    backend.addEvent('superLike');
    life([
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]);
    await tester.pumpAndSettle();
    expect(reads(), before + 1);
    expect(find.text('Someone super-liked you ⭐'), findsOneWidget);
  });

  testWidgets('it sits above the paid-plan notice, both readable', (
    tester,
  ) async {
    backend.payments['tr_1'] = {'status': 'paid', 'tier': 'plus'};
    await start(
      tester,
      large: true,
      preferences: {
        'bamboo.pendingPayments.v2.plan.$userId': <String>['tr_1'],
      },
    );
    router(tester).go(Routes.matches);
    await tester.pumpAndSettle();
    await matchArrives(tester);
    await tester.pumpAndSettle();
    final banner = tester.getRect(find.text(title));
    final notice = tester.getRect(find.byType(PlanPaidBanner));
    expect(banner.bottom, lessThan(notice.top));
    expect(banner.top, greaterThan(0));
    expect(notice.bottom, lessThanOrEqualTo(568));
    expect(find.text('OK').hitTestable(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('over a dialog or sheet too', (tester) async {
    await start(tester);
    showDialog<void>(
      context: tester.element(find.byType(BottomNav)),
      builder: (_) => const AlertDialog(title: Text('In the way')),
    ).ignore();
    await tester.pumpAndSettle();
    await matchArrives(tester);
    expect(find.text(title).hitTestable(), findsOneWidget);
    expect(tester.element(find.text(title)).colors, BambooColors.light);
    showModalBottomSheet<void>(
      context: tester.element(find.byType(AlertDialog)),
      isScrollControlled: true,
      builder: (_) => const SizedBox.expand(),
    ).ignore();
    await tester.pumpAndSettle(const Duration(milliseconds: 100));
    expect(find.text(title).hitTestable(), findsOneWidget);
  });
}
