import 'package:bamboo/logic/leaf_gust.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/leaf_gust.dart';
import 'package:bamboo/widgets/slider.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

List<TouchSample> swipe(double dx, double dy, int ms) => [
  (x: 100, y: 300, t: Duration.zero),
  (x: 100 + dx / 2, y: 300 + dy / 2, t: Duration(milliseconds: ms ~/ 2)),
  (x: 100 + dx, y: 300 + dy, t: Duration(milliseconds: ms)),
];

Finder get leaves => find.byWidgetPredicate(
  (w) => w is Image && w.image.toString().contains('leaf.png'),
);

int taps = 0;

Future<void> open(WidgetTester tester, {Widget? child}) async {
  taps = 0;
  await tester.pumpWidget(
    MaterialApp(
      theme: buildTheme(Brightness.light, textScale: 1, uiScale: 1),
      home: LeafGust(
        child: Material(
          child:
              child ??
              GestureDetector(
                behavior: HitTestBehavior.opaque,
                onTap: () => taps++,
                child: const SizedBox.expand(),
              ),
        ),
      ),
    ),
  );
}

Future<void> fling(WidgetTester tester, [Offset by = const Offset(-200, 0)]) =>
    tester.flingFrom(const Offset(400, 300), by, 2000);

void main() {
  group('readGust', () {
    test('reads the direction of a fast swipe', () {
      expect(readGust(swipe(-200, 10, 120)), GustDirection.left);
      expect(readGust(swipe(200, -20, 120)), GustDirection.right);
      expect(readGust(swipe(5, -220, 120)), GustDirection.up);
      expect(readGust(swipe(-30, 220, 120)), GustDirection.down);
    });

    test('ignores taps, short moves and slow drags', () {
      expect(readGust([(x: 1, y: 1, t: Duration.zero)]), isNull);
      expect(readGust(swipe(30, 0, 20)), isNull);
      expect(readGust(swipe(200, 0, 1000)), isNull);
    });

    test('measures speed at the end of the swipe', () {
      expect(
        readGust([
          (x: 0, y: 0, t: Duration.zero),
          (x: 20, y: 0, t: const Duration(milliseconds: 800)),
          (x: 140, y: 0, t: const Duration(milliseconds: 880)),
        ]),
        GustDirection.right,
      );
    });
  });

  group('gustLeaves', () {
    test('blows leaves the way the finger moved', () {
      for (final leaf in gustLeaves(
        GustDirection.left,
        400,
        800,
        random: () => 0.5,
      )) {
        expect(leaf.fromX, greaterThan(400));
        expect(leaf.toX, lessThan(leaf.fromX));
      }
      for (final leaf in gustLeaves(
        GustDirection.down,
        400,
        800,
        random: () => 0.5,
      )) {
        expect(leaf.fromY, lessThan(0));
        expect(leaf.toY, greaterThan(leaf.fromY));
      }
    });

    test('stops before the far side of the screen', () {
      for (final r in [0.0, 0.5, 0.999]) {
        for (final leaf in gustLeaves(
          GustDirection.right,
          400,
          800,
          random: () => r,
        )) {
          expect(leaf.toX, lessThan(400));
        }
        for (final leaf in gustLeaves(
          GustDirection.up,
          400,
          800,
          random: () => r,
        )) {
          expect(leaf.toY, greaterThan(0));
        }
      }
    });

    test('keeps every leaf inside the gust\'s time', () {
      for (final leaf in gustLeaves(GustDirection.up, 400, 800, count: 50)) {
        expect(leaf.delay + leaf.duration, lessThanOrEqualTo(gustMaxMs));
        expect(leaf.size, greaterThanOrEqualTo(14));
      }
    });
  });

  testWidgets('a fling blows 12 leaves, which go and never block a tap', (
    tester,
  ) async {
    await open(tester);
    await fling(tester);
    await tester.pump(const Duration(milliseconds: 500));
    expect(leaves, findsNWidgets(12));
    await tester.tapAt(const Offset(400, 300));
    expect(taps, 1);
    await tester.pumpAndSettle();
    expect(leaves, findsNothing);
  });

  testWidgets('one gust per cooldown, at most three at once', (tester) async {
    await open(tester);
    // Takes no frame time, so all four gusts fit in one flight.
    Future<void> flick() async {
      final finger = await tester.startGesture(const Offset(400, 300));
      for (final ms in [30, 60]) {
        await finger.moveBy(
          const Offset(-100, 0),
          timeStamp: Duration(milliseconds: ms),
        );
      }
      await finger.up(timeStamp: const Duration(milliseconds: 60));
      await tester.pump();
    }

    await flick();
    await flick();
    expect(leaves, findsNWidgets(12));
    for (var i = 0; i < 3; i++) {
      await tester.pump(const Duration(milliseconds: 460));
      await flick();
    }
    // The first flew 1.4s of its 1.6: the fourth pushed it out.
    expect(leaves, findsNWidgets(36));
    await tester.pumpAndSettle();
  });

  testWidgets('slow drags, two fingers and cancels blow nothing', (
    tester,
  ) async {
    await open(tester);
    await tester.timedDragFrom(
      const Offset(400, 300),
      const Offset(-200, 0),
      const Duration(seconds: 1),
    );
    final first = await tester.startGesture(const Offset(400, 300));
    final second = await tester.startGesture(const Offset(400, 400));
    await first.moveBy(
      const Offset(-200, 0),
      timeStamp: const Duration(milliseconds: 50),
    );
    await second.up();
    await first.up(timeStamp: const Duration(milliseconds: 50));
    final cancelled = await tester.startGesture(const Offset(400, 300));
    await cancelled.moveBy(
      const Offset(-200, 0),
      timeStamp: const Duration(milliseconds: 50),
    );
    await cancelled.cancel();
    await tester.pump();
    expect(leaves, findsNothing);
    // The next clean swipe counts again.
    await fling(tester);
    await tester.pump();
    expect(leaves, findsNWidgets(12));
    await tester.pumpAndSettle();
  });

  testWidgets('a slider drag blows none', (tester) async {
    await open(
      tester,
      child: Center(
        child: BambooSlider(
          value: 5,
          min: 1,
          max: 9,
          label: 'Count',
          onChanged: (_) {},
        ),
      ),
    );
    await tester.fling(find.byType(BambooSlider), const Offset(200, 0), 2000);
    await tester.pump();
    expect(leaves, findsNothing);
  });

  testWidgets('none under reduced motion', (tester) async {
    stillMotion(tester);
    await open(tester);
    await fling(tester);
    await tester.pump();
    expect(leaves, findsNothing);
  });

  testWidgets('the app under it is not rebuilt for the leaves', (tester) async {
    var builds = 0;
    await open(
      tester,
      child: Builder(
        builder: (context) {
          builds++;
          return const SizedBox.expand();
        },
      ),
    );
    await fling(tester);
    await tester.pump(const Duration(milliseconds: 500));
    expect(leaves, findsNWidgets(12));
    expect(builds, 1);
    await tester.pumpAndSettle();
  });
}
