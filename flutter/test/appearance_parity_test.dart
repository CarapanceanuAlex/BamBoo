import 'dart:io';

import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/swipe_burst.dart';
import 'package:bamboo/widgets/ticking.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

Map<String, Color> palette(BambooColors c) => {
  'background': c.background,
  'card': c.card,
  'primary': c.primary,
  'primaryDark': c.primaryDark,
  'onPrimary': c.onPrimary,
  'secondary': c.secondary,
  'accent': c.accent,
  'gold': c.gold,
  'onGold': c.onGold,
  'lucky': c.lucky,
  'ink': c.ink,
  'muted': c.muted,
  'border': c.border,
  'borderStrong': c.borderStrong,
  'danger': c.danger,
  'cardOverlay': c.cardOverlay,
  'shadow': c.shadow,
  'shadowDeep': c.shadowDeep,
  'lanternGlyph': c.lanternGlyph,
  'lacquer': c.lacquer,
  'paper': c.paper,
};

// "#rrggbb" or "rgba(r,g,b,a)".
Color css(String value) {
  if (value.startsWith('#')) {
    return Color(0xFF000000 | int.parse(value.substring(1), radix: 16));
  }
  final [r, g, b, a] = value
      .substring(5, value.length - 1)
      .split(',')
      .map(double.parse)
      .toList();
  return Color.fromRGBO(r.toInt(), g.toInt(), b.toInt(), a);
}

void main() {
  test('both palettes are those of the Expo theme', () {
    final source = File('../expo/src/theme.tsx').readAsStringSync();
    for (final (name, colors) in [
      ('lightTheme', BambooColors.light),
      ('darkTheme', BambooColors.dark),
    ]) {
      final body = RegExp(
        'const $name: ThemeColors = \\{(.*?)\\};',
        dotAll: true,
      ).firstMatch(source)![1]!;
      final expected = {
        for (final m in RegExp(r'(\w+): "([^"]+)"').allMatches(body))
          m[1]!: css(m[2]!),
      };
      expect(palette(colors), expected, reason: name);
    }
  });

  testWidgets('iOS Reduce Motion switched on stops what is running', (
    tester,
  ) async {
    await pumpApp(tester, auth: FakeAuth(stored: userId));
    await logIn(tester);
    await tester.tap(find.text('Bamboon').last);
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pump();
    expect(find.byType(Elapsed), findsWidgets);
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(reduceMotion: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tester.pump();
    expect(find.byType(Elapsed), findsNothing);
    await tester.pumpAndSettle();
  });
  testWidgets('reduced motion switched on clears swipe bursts', (tester) async {
    final bursts = GlobalKey<SwipeBurstsState>();
    await tester.pumpWidget(MaterialApp(home: SwipeBursts(key: bursts)));
    bursts.currentState!.fire(SwipeDirection.like);
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.byType(Image), findsWidgets);
    stillMotion(tester);
    await tester.pump();
    expect(find.byType(Image), findsNothing);
  });
}
