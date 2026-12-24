// The same cases as expo/src/{bambooFlight,currencyBurst,perkValue}.test.ts.
import 'dart:math';

import 'package:bamboo/logic/bamboo_flight.dart';
import 'package:bamboo/logic/currency_burst.dart';
import 'package:bamboo/logic/perk_value.dart';

import 'package:flutter_test/flutter_test.dart';

void main() {
  group('arcPoint', () {
    const a = Offset(10, 200);
    const b = Offset(300, 20);

    test('starts at a and ends at b', () {
      expect(arcPoint(a, b, 0, 80, 30), a);
      expect(arcPoint(a, b, 1, 80, 30), b);
    });

    test('bows above the straight line', () {
      expect(arcPoint(a, b, 0.5, 80, 0).dy, lessThan((a.dy + b.dy) / 2));
    });
  });

  test('countUpValue counts from old to new and never overshoots', () {
    expect(countUpValue(25, 30, 0, 8), 25);
    expect(countUpValue(25, 30, 4, 8), 28);
    expect(countUpValue(25, 30, 8, 8), 30);
    expect(countUpValue(25, 30, 20, 8), 30);
    expect(countUpValue(25, 30, 1, 0), 30);
  });

  test('spreadFor spans -1 to 1', () {
    expect(spreadFor(0, 8), -1);
    expect(spreadFor(7, 8), 1);
    expect(spreadFor(0, 1), 0);
  });

  test('bundleCount is 8 for the daily claim and capped at 16', () {
    expect(bundleCount(5), 8);
    expect(bundleCount(400), 15);
    expect(bundleCount(100000), 16);
  });

  group('risingPieces', () {
    test('rises from below the bottom to above the top', () {
      for (final piece in risingPieces(
        400,
        800,
        count: 30,
        random: Random(1),
      )) {
        expect(piece.fromY, greaterThanOrEqualTo(800));
        expect(piece.toY, lessThan(0));
        expect(piece.x, greaterThanOrEqualTo(0));
        expect(piece.x + piece.size, lessThanOrEqualTo(400));
      }
    });

    test("finishes inside the burst's time", () {
      for (final piece in risingPieces(
        400,
        800,
        count: 50,
        random: Random(2),
      )) {
        expect(piece.delayMs + piece.durationMs, lessThanOrEqualTo(burstMaxMs));
      }
    });
  });

  group('perk values', () {
    List<Object> shown(PerkTween t, int n) => [
      t.from,
      t.to,
      t.render(n),
      t.last,
    ];

    test('an upgrade counts between two numbers', () {
      expect(shown(upgradeTween('1 per day', '5 per day')!, 3), [
        1,
        5,
        '3 per day',
        '5 per day',
      ]);
    });

    test('an upgrade races up, then shows Unlimited', () {
      expect(shown(upgradeTween('50 per day', 'Unlimited')!, 120), [
        50,
        200,
        '120 per day',
        'Unlimited',
      ]);
    });

    test('a new perk has nothing to count', () {
      expect(upgradeTween(null, 'Included'), isNull);
    });

    test('a downgrade counts down to the Free number', () {
      expect(shown(downgradeTween('5 per day', '1 per day')!, 3), [
        5,
        1,
        'Back to 3 per day',
        'Back to 1 per day',
      ]);
    });

    test('a downgrade from Unlimited starts above the Free number', () {
      final t = downgradeTween('Unlimited', '50 per day')!;
      expect([t.from, t.to], [150, 50]);
    });

    test('a perk Free lacks has nothing to count', () {
      expect(downgradeTween('Included', null), isNull);
    });

    test('tweenValue starts at from and ends exactly on to', () {
      expect(tweenValue(150, 50, 0, 20), 150);
      expect(tweenValue(150, 50, 20, 20), 50);
      expect(tweenValue(1, 5, 25, 20), 5);
    });
  });
}
