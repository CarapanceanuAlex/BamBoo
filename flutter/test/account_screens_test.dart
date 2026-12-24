import 'dart:async';

import 'package:bamboo/screens/account.dart';
import 'package:bamboo/theme/theme.dart';
import 'package:bamboo/widgets/bottom_nav.dart';
import 'package:bamboo/widgets/button.dart';
import 'package:bamboo/widgets/panda_card.dart';
import 'package:bamboo/widgets/pressable.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

Finder control(String label) =>
    find.byWidgetPredicate((w) => w is Pressable && w.label == label);

Finder field(String label) => find.descendant(
  of: find.byWidgetPredicate(
    (w) => w is Semantics && w.properties.label == label,
  ),
  matching: find.byType(TextField),
);

Future<void> tapShown(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Future<void> press(WidgetTester tester, String label) =>
    tapShown(tester, control(label));

Future<void> type(WidgetTester tester, String label, String text) async {
  await tester.ensureVisible(field(label));
  await tester.enterText(field(label), text);
  await tester.pumpAndSettle();
}

Future<void> openAccount(
  WidgetTester tester,
  FakeBackend backend, {
  FakeAuth? auth,
  Map<String, Object> preferences = const {},
  bool small = false,
}) async {
  await pumpApp(
    tester,
    auth: auth ?? FakeAuth(stored: userId),
    api: fakeApi(backend.handle),
    preferences: preferences,
  );
  await logIn(tester);
  if (small) {
    tester.view.physicalSize = const Size(320, 568);
    await tester.pumpAndSettle();
  }
  await tester.tap(
    find.descendant(of: find.byType(BottomNav), matching: find.text('Account')),
  );
  await tester.pumpAndSettle();
}

const _keyboard = 280.0;

Future<void> keyboard(WidgetTester tester) async {
  tester.view.viewInsets = const FakeViewPadding(bottom: _keyboard);
  await tester.pumpAndSettle();
}

// Scrolled as far as the page goes, `finder` must be clear of the keyboard.
Future<void> expectAboveKeyboard(WidgetTester tester, Finder finder) async {
  final position = Scrollable.of(tester.element(finder)).position;
  position.jumpTo(position.maxScrollExtent);
  await tester.pumpAndSettle();
  expect(
    tester.getBottomLeft(finder).dy,
    lessThanOrEqualTo(tester.view.physicalSize.height - _keyboard),
  );
}

bool switched(WidgetTester tester, String label) => tester
    .widget<Switch>(
      find.descendant(
        of: find.ancestor(
          of: find.text(label),
          matching: find.byType(MergeSemantics),
        ),
        matching: find.byType(Switch),
      ),
    )
    .value;

Finder toggle(String label) => find.descendant(
  of: find.ancestor(
    of: find.text(label),
    matching: find.byType(MergeSemantics),
  ),
  matching: find.byType(Switch),
);

Button button(WidgetTester tester, String label) =>
    tester.widget<Button>(find.widgetWithText(Button, label));

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  for (final (theme, large) in [
    ('light', false),
    ('dark', false),
    ('light', true),
    ('dark', true),
  ]) {
    final name = '($theme, large: $large)';
    // Checks that the theme, sizes and screen named by the test are the ones in use.
    Future<void> open(WidgetTester tester, {FakeAuth? auth}) async {
      await openAccount(
        tester,
        backend,
        auth: auth,
        preferences: appearance(theme: theme, large: large),
        small: large,
      );
      final context = tester.element(find.byType(BottomNav));
      expect(Theme.of(context).brightness.name, theme);
      expect(context.metrics.textScale, large ? 1.25 : 0.875);
      expect(context.metrics.uiScale, large ? 1.25 : 0.875);
      expect(
        MediaQuery.sizeOf(context),
        large ? const Size(320, 568) : const Size(390, 800),
      );
    }

    testWidgets('account tab and its note $name', (tester) async {
      backend
        ..tier = 'premium'
        ..status = 'Napping';
      await open(tester);
      expect(find.text('Bao, 24'), findsWidgets);
      expect(find.text('panda@example.com'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(AccountScreen, skipOffstage: false),
          matching: find.byType(PandaCard, skipOffstage: false),
        ),
        findsOneWidget,
      );
      expect(find.text('Bamboo Premium'), findsOneWidget);
      expect(find.text('Boost now'), findsOneWidget);
      expect(find.textContaining('· Flutter edition'), findsOneWidget);

      expect(button(tester, 'Save').disabled, isTrue);
      await type(tester, 'Your note', 'Bamboo :happy:');
      await keyboard(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      expect(backend.status, 'Bamboo :happy:');
      await expectAboveKeyboard(
        tester,
        find.textContaining('· Flutter edition'),
      );
      await press(tester, 'Clear note');
      expect(backend.status, isNull);
      expect(control('Clear note'), findsNothing);
      tester.view.resetViewInsets();
      expect(tester.takeException(), isNull);
    });

    testWidgets('edit profile saves the whole form $name', (tester) async {
      await open(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Edit profile'));
      expect(find.text('Edit profile'), findsWidgets);
      expect(find.text('Step 1 of 5: Name & age'), findsNothing);
      await type(tester, 'Name', '');
      await keyboard(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      expect(find.text('Enter a name.'), findsOneWidget);
      await expectAboveKeyboard(tester, find.widgetWithText(Button, 'Save'));
      expect(backend.calls, isNot(contains('PUT /me/profile')));
      await type(tester, 'Name', 'Mei');
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      tester.view.resetViewInsets();
      await tester.pumpAndSettle();
      expect(backend.sent('PUT /me/profile').body, contains('"name":"Mei"'));
      expect(backend.calls, isNot(contains('POST /me/photos')));
      expect(find.text('Mei, 24'), findsWidgets);
      expect(tester.takeException(), isNull);
    });

    testWidgets('account details save each part $name', (tester) async {
      await open(tester);
      await press(tester, 'Account details');
      expect(button(tester, 'Save').disabled, isTrue);
      backend.on['PUT /me/email'] = (_) async =>
          jsonResponse({'error': 'Could not change your email.'}, 502);
      await type(tester, 'Email', 'new@example.com');
      await type(tester, 'Name', 'Mei');
      await keyboard(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      // The name is saved although the email is not.
      expect(find.text('Could not change your email.'), findsOneWidget);
      expect(find.text('Saved.'), findsNothing);
      await expectAboveKeyboard(tester, find.text('Change password'));
      expect(backend.sent('PUT /me/profile').body, contains('"name":"Mei"'));
      backend.on.remove('PUT /me/email');
      backend.requests.clear();
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      expect(find.text('Saved.'), findsOneWidget);
      expect(backend.calls, ['PUT /me/email']);
      expect(button(tester, 'Save').disabled, isTrue);
      tester.view.resetViewInsets();
      expect(tester.takeException(), isNull);
    });

    testWidgets('password card $name', (tester) async {
      final auth = FakeAuth(stored: userId);
      await open(tester, auth: auth);
      await press(tester, 'Account details');
      await tapShown(tester, find.text('Change password'));
      expect(auth.resets, ['panda@example.com']);
      expect(
        find.text('Check your email for a link to set a new password.'),
        findsOneWidget,
      );
      auth.resetError = StateError('boom');
      await tapShown(tester, find.text('Change password'));
      expect(find.text('Could not send the email. Try again.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('a social login gets a note $name', (tester) async {
      backend.id = 'google-oauth2|42';
      final auth = FakeAuth(stored: backend.id)..loginResult = backend.id;
      await open(tester, auth: auth);
      await press(tester, 'Account details');
      expect(
        find.text('You sign in with Google; change your password there.'),
        findsOneWidget,
      );
      expect(find.text('Change password'), findsNothing);
      expect(tester.widget<TextField>(field('Email')).readOnly, isTrue);
      expect(
        find.text('Your email is managed by Google; change it there.'),
        findsOneWidget,
      );
      await type(tester, 'Name', 'Mei');
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      expect(find.text('Saved.'), findsOneWidget);
      expect(backend.calls, isNot(contains('PUT /me/email')));
      expect(tester.takeException(), isNull);
    });

    testWidgets('discovery preferences save and reset $name', (tester) async {
      await open(tester);
      await press(tester, 'Discovery preferences');
      await press(tester, 'Increase Min age');
      expect(backend.calls, isNot(contains('PUT /me/preferences')));
      await tapShown(tester, find.widgetWithText(Button, 'Save'));
      expect(backend.sent('PUT /me/preferences').body, contains('"minAge":19'));
      // Back on Account, and Discover's sheet shows the same value.
      expect(control('Discovery preferences'), findsOneWidget);
      await tester.tap(
        find.descendant(
          of: find.byType(BottomNav),
          matching: find.text('Discover'),
        ),
      );
      await tester.pumpAndSettle();
      await press(tester, 'Filters, active');
      expect(find.text('19'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('notification toggles $name', (tester) async {
      await open(tester);
      await press(tester, 'Notifications');
      await tapShown(tester, toggle('Messages'));
      expect(backend.notifications['messages'], isFalse);
      expect(switched(tester, 'Messages'), isFalse);
      backend.on['PUT /me/notification-settings'] = (_) async =>
          jsonResponse({'error': 'Could not save.'}, 500);
      await tapShown(tester, toggle('Earnings'));
      expect(switched(tester, 'Earnings'), isTrue);
      expect(find.text('Could not save.'), findsOneWidget);
      expect(
        find.textContaining('does not show notifications yet'),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets('privacy, blocked list and unblock $name', (tester) async {
      backend.blocked.add('a');
      await open(tester);
      await press(tester, 'Privacy & safety');
      await tapShown(tester, toggle('Pause my profile'));
      expect(backend.privacy['paused'], isTrue);
      await press(tester, 'Blocked users');
      expect(find.text('Ann'), findsOneWidget);

      backend.on['DELETE /blocks/a'] = (_) async =>
          jsonResponse({'error': 'Could not unblock this profile.'}, 500);
      await press(tester, 'Unblock Ann');
      expect(find.text('Unblock Ann?'), findsOneWidget);
      await tapShown(tester, find.widgetWithText(Button, 'Unblock').last);
      expect(find.text('Ann'), findsOneWidget);
      expect(find.text('Could not unblock this profile.'), findsOneWidget);

      backend.on.remove('DELETE /blocks/a');
      await press(tester, 'Unblock Ann');
      await tapShown(tester, find.widgetWithText(Button, 'Unblock').last);
      expect(find.text('No one is blocked'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });

    testWidgets('subscription page $name', (tester) async {
      backend
        ..tier = 'plus'
        ..likes = 3
        ..renewsAt = '2027-01-24T12:00:00Z';
      await open(tester);
      await tapShown(
        tester,
        find.widgetWithText(Button, 'Manage subscription'),
      );
      expect(find.text('Renews on 24 January 2027'), findsOneWidget);
      expect(find.text('3 / unlimited'), findsOneWidget);
      expect(find.text('0 / 5'), findsOneWidget);
      await press(tester, 'Cancel subscription');
      expect(find.text('Are you sure you want to leave us?'), findsOneWidget);
      expect(backend.calls, isNot(contains('DELETE /me/subscription')));
      expect(tester.takeException(), isNull);
    });

    testWidgets('delete account asks for the word $name', (tester) async {
      backend.on['DELETE /me'] = (_) async =>
          jsonResponse({'error': 'Could not delete your account.'}, 502);
      await open(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Delete account'));
      expect(button(tester, 'Delete my account').disabled, isTrue);
      await type(tester, 'Type DELETE to confirm', 'DELETE');
      await keyboard(tester);
      await tapShown(tester, find.widgetWithText(Button, 'Delete my account'));
      expect(find.text('Could not delete your account.'), findsOneWidget);
      final cancel = find.widgetWithText(Button, 'Cancel');
      await tester.ensureVisible(cancel);
      await tester.pumpAndSettle();
      expect(
        tester.getBottomLeft(cancel).dy,
        lessThanOrEqualTo(tester.view.physicalSize.height - _keyboard),
      );
      backend.on.remove('DELETE /me');
      await tapShown(tester, find.widgetWithText(Button, 'Delete my account'));
      tester.view.resetViewInsets();
      await tester.pumpAndSettle();
      expect(backend.deleted, isTrue);
      expect(find.text('Delete your account?'), findsNothing);
      expect(find.text('Create account'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('a delete in flight keeps the dialog and runs once', (
    tester,
  ) async {
    final answer = Completer<http.Response>();
    backend.on['DELETE /me'] = (_) => answer.future;
    final auth = FakeAuth(stored: userId)..logOutError = StateError('boom');
    await openAccount(tester, backend, auth: auth);
    await tapShown(tester, find.widgetWithText(Button, 'Delete account'));
    await type(tester, 'Type DELETE to confirm', 'DELETE');
    final delete = find.widgetWithText(Button, 'Delete my account');
    await tester.ensureVisible(delete);
    await tester.tap(delete);
    await tester.tap(delete);
    await tester.pump();
    await tester.binding.handlePopRoute();
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.text('Delete your account?'), findsOneWidget);
    expect(button(tester, 'Cancel').disabled, isTrue);
    answer.complete(http.Response('', 204));
    await tester.pumpAndSettle();
    expect(backend.calls.where((c) => c == 'DELETE /me'), hasLength(1));
    expect(
      find.text('Your account was deleted, but signing out of Auth0 failed.'),
      findsOneWidget,
    );
  });

  testWidgets('a save in flight holds its page', (tester) async {
    final answer = Completer<http.Response>();
    backend.on['PUT /me/profile'] = (_) => answer.future;
    await openAccount(tester, backend);
    await tapShown(tester, find.widgetWithText(Button, 'Edit profile'));
    final save = find.widgetWithText(Button, 'Save');
    await tester.ensureVisible(save);
    await tester.pumpAndSettle();
    await tester.tap(save);
    await tester.pump();
    await tester.binding.handlePopRoute();
    await tester.pump(const Duration(seconds: 1));
    expect(save, findsOneWidget);
    answer.complete(jsonResponse({'error': 'Could not save.'}, 500));
    await tester.pumpAndSettle();
    expect(find.text('Could not save.'), findsOneWidget);
  });

  testWidgets('leaving the form drops the edits', (tester) async {
    await openAccount(tester, backend);
    await tapShown(tester, find.widgetWithText(Button, 'Edit profile'));
    await type(tester, 'Name', 'Mei');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Bao, 24'), findsWidgets);
    expect(backend.calls, isNot(contains('PUT /me/profile')));
  });

  testWidgets('account actions are the lower buttons', (tester) async {
    await openAccount(tester, backend);
    for (final label in [
      'Edit profile',
      'Save',
      'Upgrade',
      'Log out',
      'Delete account',
    ]) {
      final found = find.widgetWithText(Button, label);
      await tester.ensureVisible(found);
      expect(tester.getSize(found).height, minTouchTarget, reason: label);
    }
  });

  testWidgets('toggles are switches to screen readers', (tester) async {
    final semantics = tester.ensureSemantics();
    await openAccount(tester, backend);
    await press(tester, 'Privacy & safety');
    expect(
      tester.getSemantics(toggle('Show my distance')),
      isSemantics(
        label: 'Show my distance\nOthers see how far away you are.',
        hasToggledState: true,
        isToggled: true,
      ),
    );
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
    await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
    semantics.dispose();
  });

  for (final (page, path, label) in [
    ('Notifications', '/me/notification-settings', 'Messages'),
    ('Privacy & safety', '/me/privacy', 'Pause my profile'),
  ]) {
    testWidgets('$page forgets a save error once left', (tester) async {
      backend.on['PUT $path'] = (_) async =>
          jsonResponse({'error': 'Could not save.'}, 500);
      await openAccount(tester, backend);
      await press(tester, page);
      await tapShown(tester, toggle(label));
      expect(find.text('Could not save.'), findsOneWidget);
      await press(tester, 'Back');
      await press(tester, page);
      expect(find.text(label), findsOneWidget);
      expect(find.text('Could not save.'), findsNothing);
    });
  }

  testWidgets('a settings page that cannot load says so', (tester) async {
    backend.on['GET /me/privacy'] = (_) async =>
        jsonResponse({'error': 'Nope.'}, 500);
    await openAccount(tester, backend);
    await press(tester, 'Privacy & safety');
    expect(find.text('Your settings could not be loaded.'), findsOneWidget);
    backend.on.remove('GET /me/privacy');
    await tapShown(tester, find.text('Try again'));
    expect(find.text('Pause my profile'), findsOneWidget);
  });
}
