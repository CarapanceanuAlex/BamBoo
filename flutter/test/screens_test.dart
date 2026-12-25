import 'package:bamboo/app.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/app_modal.dart';
import 'package:bamboo/widgets/text_field.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

void main() {
  for (final mode in [ThemeMode.light, ThemeMode.dark]) {
    final preferences = {
      'bamboo.preferences.v1': '{"themeMode":"${mode.name}"}',
    };
    final colors = mode == ThemeMode.dark
        ? BambooColors.dark
        : BambooColors.light;

    testWidgets('welcome renders in ${mode.name}', (tester) async {
      final semantics = tester.ensureSemantics();
      await pumpApp(tester, preferences: preferences);
      expect(find.bySemanticsLabel('BamBoo logo'), findsOneWidget);
      expect(find.text('Create account'), findsOneWidget);
      expect(find.text('Log in'), findsOneWidget);
      expect(tester.element(find.text('Log in')).colors, colors);
      await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      semantics.dispose();
    });

    testWidgets('onboarding pages through in ${mode.name}', (tester) async {
      await pumpApp(tester, onboardingSeen: false, preferences: preferences);
      expect(tester.element(find.text('Next')).colors, colors);
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();
      // A swipe past a quarter of the width turns the page.
      await tester.drag(find.text('Match and chat'), const Offset(-150, 0));
      await tester.pumpAndSettle();
      expect(find.text('Skip'), findsNothing);
      await tester.tap(find.text('Get started'));
      await tester.pumpAndSettle();
      expect(find.text('Create account'), findsOneWidget);
    });
  }

  testWidgets('the largest sizes fit a small phone', (tester) async {
    await pumpApp(
      tester,
      onboardingSeen: false,
      preferences: {
        'bamboo.preferences.v1': '{"textScale":1.25,"uiScale":1.25}',
      },
    );
    tester.view.physicalSize = const Size(360, 640);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('a build without Auth0 config says so', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authClientProvider.overrideWithValue(null)],
        child: const BambooApp(),
      ),
    );
    expect(find.text('Auth0 is not configured'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
  });

  testWidgets('modal and text field render', (tester) async {
    await pumpApp(tester);
    final context = tester.element(find.text('Log in'));
    showAppModal<void>(
      context,
      (context) => AppModal(
        title: 'Sure?',
        primaryAction: ModalAction(
          label: 'Yes',
          onPressed: () => Navigator.of(context).pop(),
        ),
        child: const BambooTextField(label: 'Name', error: 'Required.'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Required.'), findsOneWidget);
    await tester.tap(find.text('Yes'));
    await tester.pumpAndSettle();
    expect(find.text('Sure?'), findsNothing);
  });
}
