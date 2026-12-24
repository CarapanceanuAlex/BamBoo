import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/button.dart';
import 'package:bamboo/widgets/text_field.dart';
import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

void main() {
  testWidgets('iOS Reduce Motion counts as reduced motion', (tester) async {
    late bool reduced;
    Widget probe() => MaterialApp(
      home: Builder(
        builder: (context) {
          reduced = reduceMotion(context);
          return const SizedBox();
        },
      ),
    );
    await tester.pumpWidget(probe());
    expect(reduced, isFalse);

    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(reduceMotion: true);
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    await tester.pumpWidget(probe());
    expect(reduced, isTrue);
  });

  testWidgets('a text field is at least 44 high at the default size', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildTheme(Brightness.light, textScale: 0.875, uiScale: 0.875),
        home: const Material(
          child: Center(child: BambooTextField(label: 'Name')),
        ),
      ),
    );
    expect(
      tester.getSize(find.byType(TextField)).height,
      greaterThanOrEqualTo(minTouchTarget),
    );
  });

  testWidgets('nav items are tabs and Log out fills the page', (tester) async {
    await pumpApp(tester, auth: FakeAuth(stored: userId));
    // A restored session enters from the welcome screen.
    await tester.tap(find.text('Log in'));
    await tester.pumpAndSettle();
    final account = find.bySemanticsLabel('Account');
    expect(tester.getSemantics(account.last).role, SemanticsRole.tab);
    await tester.tap(account.last);
    await tester.pumpAndSettle();
    final logOut = find.widgetWithText(Button, 'Log out');
    expect(tester.getSize(logOut).width, greaterThan(300));
  });
}
