import 'package:bamboo/models/user.dart';
import 'package:bamboo/router.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

Finder navTab(String label) =>
    find.descendant(of: find.byType(BottomNav), matching: find.text(label));

void main() {
  const signedOut = Session(SessionStatus.signedOut);
  final noProfile = Session(
    SessionStatus.signedIn,
    const User(id: userId, email: 'a@b.co'),
  );
  final ready = Session(
    SessionStatus.signedIn,
    User.fromJson(meBody(profile: true)),
  );

  test('redirects like the Expo guards', () {
    const loading = Session(SessionStatus.loading);
    const error = Session(SessionStatus.error);
    expect(appRedirect(loading, false, '/account'), isNull);
    expect(appRedirect(signedOut, false, '/'), '/onboarding');
    expect(appRedirect(signedOut, true, '/'), isNull);
    expect(appRedirect(signedOut, true, '/discover'), '/');
    expect(appRedirect(signedOut, true, '/profile-setup'), '/');
    expect(appRedirect(error, true, '/shop'), '/');
    expect(appRedirect(ready, false, '/'), isNull);
    expect(appRedirect(ready, true, '/matches'), isNull);
    expect(appRedirect(noProfile, true, '/discover'), '/profile-setup');
    expect(appRedirect(noProfile, true, '/profile-setup'), isNull);
  });

  testWidgets('a first launch shows the slides, once', (tester) async {
    await pumpApp(tester, onboardingSeen: false);
    expect(find.text('Swipe pandas you like'), findsOneWidget);
    await tester.tap(find.text('Skip'));
    await tester.pumpAndSettle();
    expect(find.text('Create account'), findsOneWidget);
    expect(find.text('Swipe pandas you like'), findsNothing);
  });

  testWidgets('a restored session waits on the welcome screen', (tester) async {
    await pumpApp(tester, auth: FakeAuth(stored: userId));
    expect(find.text('Create account'), findsOneWidget);
    await tester.tap(find.text('Log in'));
    await tester.pumpAndSettle();
    expect(find.byType(BottomNav), findsOneWidget);
  });

  testWidgets('tabs switch, back returns to Discover, logout leaves', (
    tester,
  ) async {
    stillMotion(tester);
    await pumpApp(tester);
    await tester.tap(find.text('Log in'));
    await tester.pumpAndSettle();
    for (final tab in ['Matches', 'Bamboon', 'Shop', 'Account']) {
      await tester.tap(navTab(tab));
      await tester.pumpAndSettle();
    }
    expect(find.text('Appearance'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Appearance'), findsNothing);
    expect(find.text('Ann, 25'), findsOneWidget);

    await tester.tap(navTab('Account'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Log out'));
    await tester.drag(find.text('Log out'), const Offset(0, -300));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Log out'));
    await tester.pumpAndSettle();
    expect(find.text('Create account'), findsOneWidget);
  });

  testWidgets('an account without a profile goes to profile setup', (
    tester,
  ) async {
    await pumpApp(tester, api: fakeApi((_) async => jsonResponse(meBody())));
    await tester.tap(find.text('Create account'));
    await tester.pumpAndSettle();
    expect(find.text('Your panda profile'), findsOneWidget);
    await tester.tap(find.text('Log out'));
    await tester.pumpAndSettle();
    expect(find.text('Create account'), findsOneWidget);
  });

  testWidgets('a session error offers retry and log out', (tester) async {
    var up = false;
    await pumpApp(
      tester,
      auth: FakeAuth(stored: userId),
      api: fakeApi((_) async {
        if (!up) throw http.ClientException('down');
        return jsonResponse(meBody(profile: true));
      }),
    );
    expect(find.text('Your profile could not be loaded.'), findsOneWidget);
    expect(find.text('Log out'), findsOneWidget);
    up = true;
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Your profile could not be loaded.'), findsNothing);
    expect(find.text('Create account'), findsOneWidget);
  });

  testWidgets('appearance choices apply and persist', (tester) async {
    await pumpApp(tester, auth: FakeAuth(stored: userId));
    await tester.tap(find.text('Log in'));
    await tester.pumpAndSettle();
    await tester.tap(navTab('Account'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.bySemanticsLabel('Dark'));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel('Dark'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.bySemanticsLabel('Text size: Large'));
    await tester.tap(find.bySemanticsLabel('Text size: Large'));
    await tester.pumpAndSettle();

    final context = tester.element(find.text('Appearance'));
    expect(Theme.of(context).brightness, Brightness.dark);
    expect(context.metrics.textScale, 1.125);
    expect(context.metrics.uiScale, 0.875);
  });
}
