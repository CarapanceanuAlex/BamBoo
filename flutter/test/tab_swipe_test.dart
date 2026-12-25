import 'dart:async';

import 'package:bamboo/logic/tab_swipe.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/screens/bamboon.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:bamboo/widgets/slider.dart';
import 'package:bamboo/widgets/swipe_card.dart';
import 'package:bamboo/widgets/tab_swipe.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'support.dart';

// A bare TabSwipe over three coloured pages.
Future<List<int>> pages(
  WidgetTester tester, {
  int index = 1,
  Widget? child,
}) async {
  final selected = <int>[];
  var current = index;
  await tester.pumpWidget(
    MaterialApp(
      theme: buildTheme(Brightness.light, textScale: 1, uiScale: 1),
      home: Material(
        child: StatefulBuilder(
          builder: (context, setState) => TabSwipe(
            index: current,
            onSelect: (i) {
              selected.add(i);
              setState(() => current = i);
            },
            children: [
              for (var i = 0; i < 3; i++)
                Center(
                  child: i == 1 && child != null ? child : Text('page $i'),
                ),
            ],
          ),
        ),
      ),
    ),
  );
  return selected;
}

double left(WidgetTester tester, String text) =>
    tester.getCenter(find.text(text)).dx;

Finder navTab(String label) =>
    find.descendant(of: find.byType(BottomNav), matching: find.text(label));

// Which tab the nav highlights.
int tabIndex(WidgetTester tester) =>
    tester.widget<BottomNav>(find.byType(BottomNav)).index;

Future<FakeBackend> app(WidgetTester tester, {bool motion = false}) async {
  if (!motion) stillMotion(tester);
  final backend = FakeBackend();
  await pumpApp(
    tester,
    auth: FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
  );
  await logIn(tester);
  return backend;
}

Future<void> to(WidgetTester tester, String location) async {
  GoRouter.of(tester.element(find.byType(BottomNav))).go(location);
  await tester.pumpAndSettle();
}

// A drag from a blank spot under the header, slow enough to be no flick.
Future<void> drag(WidgetTester tester, double dx, [double y = 300]) async {
  await tester.timedDragFrom(
    Offset(195, y),
    Offset(dx, 0),
    const Duration(seconds: 1),
  );
  await tester.pumpAndSettle();
}

void main() {
  group('maths', () {
    test('neighbours stop at the ends', () {
      expect(neighbourIndex(1, 1, 5), 2);
      expect(neighbourIndex(1, -1, 5), 0);
      expect(neighbourIndex(0, -1, 5), isNull);
      expect(neighbourIndex(4, 1, 5), isNull);
    });

    test('the page follows the finger, one tab at most', () {
      expect(dragPosition(1, -100, 400, 5), closeTo(1.25, 1e-9));
      expect(dragPosition(1, 100, 400, 5), closeTo(0.75, 1e-9));
      expect(dragPosition(2, -9000, 400, 5), 3);
      expect(dragPosition(2, 9000, 400, 5), 1);
    });

    test('it resists past the first and last tab', () {
      expect(dragPosition(0, 100, 400, 5), closeTo(-0.075, 1e-9));
      expect(dragPosition(4, -100, 400, 5), closeTo(4.075, 1e-9));
      expect(dragPosition(0, 9000, 400, 5), closeTo(-0.3, 1e-9));
    });

    test('release: a third of the width or a flick the way it went', () {
      expect(releaseTarget(1, -140, 0, 400, 5), 2);
      expect(releaseTarget(1, 140, 0, 400, 5), 0);
      expect(releaseTarget(1, -100, 100, 400, 5), 1);
      expect(releaseTarget(1, -60, -900, 400, 5), 2);
      expect(releaseTarget(1, -60, 900, 400, 5), 1);
      expect(releaseTarget(0, 300, 0, 400, 5), 0);
      expect(releaseTarget(4, -300, -900, 400, 5), 4);
    });
  });

  testWidgets('a long drag or a flick switches, a short one springs back', (
    tester,
  ) async {
    final selected = await pages(tester);
    await drag(tester, -100);
    expect(selected, isEmpty);
    expect(left(tester, 'page 1'), 400);
    await drag(tester, -400);
    expect(selected, [2]);
    await tester.flingFrom(const Offset(400, 300), const Offset(80, 0), 1000);
    await tester.pumpAndSettle();
    expect(selected, [2, 1]);
  });

  testWidgets('the neighbour slides in beside the page, and only then', (
    tester,
  ) async {
    await pages(tester);
    expect(find.text('page 2'), findsNothing);
    final finger = await tester.startGesture(const Offset(400, 300));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-100, 0));
    await tester.pump();
    // Travel counts from where the swipe was claimed.
    expect(left(tester, 'page 1'), 300);
    expect(left(tester, 'page 2'), 1100);
    // Only peeked at: nothing runs or is read out there.
    final peeked = tester.element(find.text('page 2'));
    expect(TickerMode.valuesOf(peeked).enabled, isFalse);
    await finger.up();
    await tester.pumpAndSettle();
    expect(find.text('page 2'), findsNothing);
  });

  testWidgets('the ends resist', (tester) async {
    final selected = await pages(tester, index: 0);
    final finger = await tester.startGesture(const Offset(100, 300));
    await finger.moveBy(const Offset(30, 0));
    await finger.moveBy(const Offset(200, 0));
    await tester.pump();
    expect(left(tester, 'page 0'), 460);
    await finger.up();
    await tester.pumpAndSettle();
    expect(left(tester, 'page 0'), 400);
    expect(selected, isEmpty);
  });

  testWidgets('going up or down first leaves the page alone', (tester) async {
    final selected = await pages(tester);
    final finger = await tester.startGesture(const Offset(400, 300));
    await finger.moveBy(const Offset(0, 13));
    await finger.moveBy(const Offset(-400, 0));
    await finger.up();
    await tester.pumpAndSettle();
    expect(selected, isEmpty);
    expect(left(tester, 'page 1'), 400);
  });

  testWidgets('a second finger before the swipe starts calls it off', (
    tester,
  ) async {
    final selected = await pages(tester);
    final first = await tester.startGesture(const Offset(400, 300));
    final second = await tester.startGesture(const Offset(400, 400));
    await first.moveBy(const Offset(-400, 0));
    await first.up();
    await second.up();
    await tester.pumpAndSettle();
    expect(selected, isEmpty);
  });

  testWidgets('sideways scrollers, sliders and NoTabSwipe keep their drag', (
    tester,
  ) async {
    final scroll = ScrollController();
    addTearDown(scroll.dispose);
    var value = 5;
    final selected = await pages(
      tester,
      child: Column(
        children: [
          SizedBox(
            height: 100,
            child: ListView(
              controller: scroll,
              scrollDirection: Axis.horizontal,
              children: const [SizedBox(width: 2000)],
            ),
          ),
          StatefulBuilder(
            builder: (context, setState) => BambooSlider(
              value: value,
              min: 1,
              max: 9,
              label: 'Count',
              onChanged: (next) => setState(() => value = next),
            ),
          ),
          const NoTabSwipe(
            child: ColoredBox(
              color: Colors.red,
              child: SizedBox(height: 100, width: 800),
            ),
          ),
        ],
      ),
    );
    await tester.drag(find.byType(ListView), const Offset(-300, 0));
    await tester.drag(find.byType(BambooSlider), const Offset(500, 0));
    await tester.drag(find.byType(NoTabSwipe), const Offset(-500, 0));
    await tester.pumpAndSettle();
    expect(scroll.offset, greaterThan(200));
    expect(value, 9);
    expect(selected, isEmpty);
  });

  testWidgets('a cancelled drag settles back', (tester) async {
    final selected = await pages(tester);
    final finger = await tester.startGesture(const Offset(400, 300));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-400, 0));
    await finger.cancel();
    await tester.pumpAndSettle();
    expect(selected, isEmpty);
    expect(left(tester, 'page 1'), 400);
  });

  testWidgets('swiping switches tabs, and the nav on release', (tester) async {
    await app(tester, motion: true);
    await to(tester, Routes.matches);
    final finger = await tester.startGesture(const Offset(195, 500));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-200, 0));
    await tester.pump();
    expect(tabIndex(tester), 1);
    await finger.up();
    await tester.pump(const Duration(milliseconds: 20));
    expect(tabIndex(tester), 2);
    // Bamboon's plus shines for ever, so no settling.
    await tester.pump(const Duration(seconds: 1));
  });

  testWidgets('tabs keep their state, and a swipe asks for nothing again', (
    tester,
  ) async {
    final backend = await app(tester);
    await to(tester, Routes.account);
    await tester.drag(find.text('Appearance'), const Offset(0, -200));
    await tester.pumpAndSettle();
    final at = tester.getTopLeft(find.text('Appearance'));
    final calls = backend.calls.length;
    await drag(tester, 250, 500);
    expect(tabIndex(tester), 3);
    await drag(tester, -250, 150);
    expect(tabIndex(tester), 4);
    expect(tester.getTopLeft(find.text('Appearance')), at);
    expect(backend.calls.length, calls);
  });

  testWidgets('the Discover card keeps its drag', (tester) async {
    await app(tester);
    await tester.timedDrag(
      find.byType(SwipeCard).last,
      const Offset(-60, 0),
      const Duration(seconds: 1),
    );
    await tester.pumpAndSettle();
    expect(tabIndex(tester), 0);
    // Above the deck the tab moves.
    await drag(tester, -250, 60);
    expect(tabIndex(tester), 1);
  });

  testWidgets('a nav tap mid-swipe jumps at once', (tester) async {
    await app(tester, motion: true);
    await to(tester, Routes.matches);
    final finger = await tester.startGesture(const Offset(195, 500));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-100, 0));
    await tester.pump();
    await tester.tap(navTab('Account'));
    await tester.pump();
    await tester.pump();
    expect(tester.getTopLeft(find.text('Appearance')).dx, lessThan(100));
    await finger.moveBy(const Offset(-300, 0));
    await finger.up();
    await tester.pumpAndSettle();
    expect(tabIndex(tester), 4);
  });

  testWidgets('a tab once swiped to can still be tapped to', (tester) async {
    await app(tester);
    await to(tester, Routes.matches);
    await drag(tester, -250, 500);
    expect(tabIndex(tester), 2);
    for (final (tab, index) in [('Discover', 0), ('Bamboon', 2)]) {
      await tester.tap(navTab(tab));
      await tester.pumpAndSettle();
      expect(tabIndex(tester), index);
    }
    expect(find.byType(BamboonScreen).hitTestable(), findsOneWidget);
  });

  testWidgets('a page pushed mid-swipe cancels it', (tester) async {
    await app(tester);
    await to(tester, Routes.matches);
    final finger = await tester.startGesture(const Offset(195, 500));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-200, 0));
    await tester.pump();
    final router = GoRouter.of(tester.element(find.byType(BottomNav)));
    unawaited(router.push(Routes.blocked));
    await tester.pumpAndSettle();
    await finger.up();
    await tester.pumpAndSettle();
    expect(
      router.routerDelegate.currentConfiguration.last.matchedLocation,
      Routes.blocked,
    );
    router.pop();
    await tester.pumpAndSettle();
    expect(tabIndex(tester), 1);
  });

  testWidgets('the selected tab fills its share of the nav', (tester) async {
    await app(tester);
    final box = find
        .ancestor(of: navTab('Discover'), matching: find.byType(Container))
        .first;
    final nav = tester.getSize(find.byType(BottomNav)).width;
    expect(tester.getSize(box).width, closeTo((nav - 8) / 5, 0.5));
  });

  testWidgets('a tab out of view holds no focus', (tester) async {
    final focus = FocusNode();
    addTearDown(focus.dispose);
    await pages(tester, child: TextField(focusNode: focus));
    focus.requestFocus();
    await tester.pump();
    expect(focus.hasFocus, isTrue);
    await drag(tester, -400, 100);
    expect(find.byType(TextField), findsNothing);
    expect(focus.hasFocus, isFalse);
    focus.requestFocus();
    await tester.pump();
    expect(focus.hasFocus, isFalse);
  });

  testWidgets('the landing jumps under reduced motion', (tester) async {
    stillMotion(tester);
    await pages(tester);
    final finger = await tester.startGesture(const Offset(400, 300));
    await finger.moveBy(const Offset(-30, 0));
    await finger.moveBy(const Offset(-350, 0));
    await finger.up();
    await tester.pump();
    expect(left(tester, 'page 2'), 400);
    expect(find.text('page 1'), findsNothing);
  });

  testWidgets('the bottom nav starts no swipe', (tester) async {
    await app(tester);
    await to(tester, Routes.matches);
    await drag(tester, -250, 770);
    expect(tabIndex(tester), 1);
  });

  testWidgets('a swipe back on a pushed page still closes it', (tester) async {
    final backend = FakeBackend();
    stillMotion(tester);
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures();
    await pumpApp(
      tester,
      auth: FakeAuth(stored: userId),
      api: fakeApi(backend.handle),
    );
    await logIn(tester);
    unawaited(
      GoRouter.of(tester.element(find.byType(BottomNav))).push(Routes.blocked),
    );
    await tester.pumpAndSettle();
    await tester.dragFrom(const Offset(5, 400), const Offset(300, 0));
    await tester.pumpAndSettle();
    expect(find.byType(BottomNav), findsOneWidget);
    expect(tabIndex(tester), 0);
  }, variant: TargetPlatformVariant.only(TargetPlatform.iOS));
}
