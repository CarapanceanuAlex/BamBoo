import 'dart:async';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/logic/account.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/logic/time.dart';
import 'package:bamboo/models/settings.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/discover.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/preferences.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/status.dart';
import 'package:bamboo/state/subscription.dart';
import 'package:bamboo/state/toggles.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

late FakeBackend backend;
late FakeAuth auth;

Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 5));

Future<http.Response> down(http.Request _) async =>
    jsonResponse({'error': 'Nope.'}, 500);

// Holds each request until the test answers it.
class Held {
  final requests = <http.Request>[];
  final answers = <Completer<http.Response>>[];

  Future<http.Response> call(http.Request request) {
    requests.add(request);
    answers.add(Completer());
    return answers.last.future;
  }

  void ok(int index) =>
      answers[index].complete(http.Response(requests[index].body, 200));

  void fail(int index) =>
      answers[index].complete(jsonResponse({'error': 'Nope.'}, 500));
}

Future<ProviderContainer> signedIn() async {
  final c = ProviderContainer(
    overrides: [
      authClientProvider.overrideWithValue(auth),
      apiClientProvider.overrideWithValue(fakeApi(backend.handle)),
    ],
  );
  addTearDown(c.dispose);
  c.listen(sessionProvider, (_, _) {});
  await settle();
  c.listen(privacyProvider, (_, _) {});
  c.listen(notificationsProvider, (_, _) {});
  c.listen(discoveryProvider, (_, _) {});
  c.listen(myStatusProvider, (_, _) {});
  c.listen(matchesProvider, (_, _) {});
  c.listen(planProvider, (_, _) {});
  c.listen(deckProvider, (_, _) {});
  await settle();
  return c;
}

void main() {
  // The plan store watches the app's lifecycle.
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() {
    backend = FakeBackend();
    auth = FakeAuth(stored: userId);
  });

  PrivacyNotifier privacy(ProviderContainer c) =>
      c.read(privacyProvider.notifier);
  Map<PrivacyKey, bool> shown(ProviderContainer c) =>
      c.read(privacyProvider).value!;
  SessionNotifier session(ProviderContainer c) =>
      c.read(sessionProvider.notifier);
  SessionStatus status(ProviderContainer c) => c.read(sessionProvider).status;

  group('settings saves', () {
    test('show at once and reach the server', () async {
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      expect(shown(c)[PrivacyKey.paused], isTrue);
      await settle();
      expect(backend.privacy['paused'], isTrue);
      c
          .read(notificationsProvider.notifier)
          .toggle(NotificationKey.messages, false);
      await settle();
      expect(backend.notifications['messages'], isFalse);
      expect(backend.notifications['earnings'], isTrue);
    });

    test('go one at a time', () async {
      final held = Held();
      backend.on['PUT /me/privacy'] = held.call;
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      await settle();
      privacy(c).toggle(PrivacyKey.showStatus, false);
      await settle();
      expect(held.requests, hasLength(1));
      held.ok(0);
      await settle();
      expect(held.requests, hasLength(2));
      held.ok(1);
      await settle();
      expect(shown(c)[PrivacyKey.paused], isTrue);
      expect(shown(c)[PrivacyKey.showStatus], isFalse);
    });

    test('an older failure takes back only its own field', () async {
      final held = Held();
      backend.on['PUT /me/privacy'] = held.call;
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      await settle();
      privacy(c).toggle(PrivacyKey.showStatus, false);
      held.fail(0);
      await settle();
      expect(shown(c)[PrivacyKey.paused], isFalse);
      expect(shown(c)[PrivacyKey.showStatus], isFalse);
      expect(c.read(privacyProvider).error, 'Nope.');
      // The next request does not send the failed change again.
      expect(held.requests[1].body, contains('"paused":false'));
      held.ok(1);
      await settle();
      expect(shown(c)[PrivacyKey.showStatus], isFalse);
      expect(c.read(privacyProvider).error, 'Nope.');
    });

    test('a later failure leaves the earlier success', () async {
      final held = Held();
      backend.on['PUT /me/privacy'] = held.call;
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      await settle();
      privacy(c).toggle(PrivacyKey.showDistance, false);
      held.ok(0);
      await settle();
      held.fail(1);
      await settle();
      expect(shown(c)[PrivacyKey.paused], isTrue);
      expect(shown(c)[PrivacyKey.showDistance], isTrue);
    });

    test(
      'the newest choice of one setting survives an older failure',
      () async {
        final held = Held();
        backend.on['PUT /me/privacy'] = held.call;
        final c = await signedIn();
        privacy(c).toggle(PrivacyKey.paused, true);
        await settle();
        privacy(c).toggle(PrivacyKey.paused, false);
        privacy(c).toggle(PrivacyKey.paused, true);
        held.fail(0);
        await settle();
        expect(shown(c)[PrivacyKey.paused], isTrue);
        expect(c.read(privacyProvider).error, isNull);
        held.ok(1);
        await settle();
        held.ok(2);
        await settle();
        expect(shown(c)[PrivacyKey.paused], isTrue);
      },
    );

    test('when all fail, the server value comes back', () async {
      backend.on['PUT /me/privacy'] = down;
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      privacy(c).toggle(PrivacyKey.paused, false);
      privacy(c).toggle(PrivacyKey.showStatus, false);
      await settle();
      expect(shown(c)[PrivacyKey.paused], isFalse);
      expect(shown(c)[PrivacyKey.showStatus], isTrue);
      expect(c.read(privacyProvider).error, 'Nope.');
    });

    test('a failed filter save keeps the newer choice', () async {
      final held = Held();
      backend.on['PUT /me/preferences'] = held.call;
      final c = await signedIn();
      final filters = c.read(discoveryProvider.notifier);
      final first = filters.save(
        c.read(discoveryProvider).value!.copyWith(minAge: 30),
      );
      await settle();
      final second = filters.save(
        c.read(discoveryProvider).value!.copyWith(maxAge: 40),
      );
      held.fail(0);
      expect(await first, 'Nope.');
      await settle();
      held.ok(1);
      expect(await second, isNull);
      final value = c.read(discoveryProvider).value!;
      expect((value.minAge, value.maxAge), (18, 40));
    });

    test('a failed save of nothing new still answers why', () async {
      backend.on['PUT /me/preferences'] = down;
      final c = await signedIn();
      final filters = c.read(discoveryProvider.notifier);
      expect(await filters.save(c.read(discoveryProvider).value!), 'Nope.');
    });

    test('a failed load can be tried again', () async {
      backend.on['GET /me/privacy'] = down;
      final c = await signedIn();
      expect(c.read(privacyProvider).failed, isTrue);
      backend.on.remove('GET /me/privacy');
      privacy(c).reload();
      await settle();
      expect(shown(c)[PrivacyKey.showStatus], isTrue);
    });

    test('a late failure after logout changes nothing', () async {
      final held = Held();
      backend.on['PUT /me/privacy'] = held.call;
      final c = await signedIn();
      privacy(c).toggle(PrivacyKey.paused, true);
      await settle();
      await session(c).logOut();
      await settle();
      held.fail(0);
      await settle();
      expect(c.read(privacyProvider).value, isNull);
      expect(c.read(privacyProvider).error, isNull);
    });
  });

  group('note', () {
    test('saves, trims and clears', () async {
      final c = await signedIn();
      final note = c.read(myStatusProvider.notifier);
      await note.save('  Munching  ');
      expect(c.read(myStatusProvider)!.text, 'Munching');
      await note.save('');
      expect(c.read(myStatusProvider), isNull);
    });

    test('a failed save throws and keeps the old note', () async {
      backend.status = 'Old';
      final c = await signedIn();
      await expectLater(
        c.read(myStatusProvider.notifier).save('a' * 61),
        apiError('Keep your note to 60 characters.', 400),
      );
      expect(c.read(myStatusProvider)!.text, 'Old');
    });

    test('a failed save leaves a slow first load to arrive', () async {
      final first = Completer<http.Response>();
      backend.on['GET /me/status'] = (_) => first.future;
      backend.on['PUT /me/status'] = down;
      final c = await signedIn();
      await expectLater(
        c.read(myStatusProvider.notifier).save('New'),
        apiError('Nope.', 500),
      );
      first.complete(
        jsonResponse({
          'status': {'text': 'Old', 'updatedAt': '2026-12-24T08:00:00Z'},
        }),
      );
      await settle();
      expect(c.read(myStatusProvider)!.text, 'Old');
    });

    test('a late answer after logout is dropped', () async {
      final held = Held();
      backend.on['PUT /me/status'] = held.call;
      final c = await signedIn();
      final saving = c.read(myStatusProvider.notifier).save('Hi');
      await settle();
      await session(c).logOut();
      await settle();
      held.answers[0].complete(
        jsonResponse({
          'status': {'text': 'Hi', 'updatedAt': '2026-12-24T08:00:00Z'},
        }),
      );
      await saving;
      expect(c.read(myStatusProvider), isNull);
    });
  });

  group('email', () {
    test('keeps the new address when the profile is saved after it', () async {
      final c = await signedIn();
      await session(c).updateEmail('new@example.com');
      expect(c.read(sessionProvider).user!.email, 'new@example.com');
      // The backend answers this one with the token's old address.
      await session(c).saveProfile(c.read(sessionProvider).user!.profile!);
      expect(c.read(sessionProvider).user!.email, 'new@example.com');
    });

    test('a late answer after logout is dropped', () async {
      final held = Held();
      backend.on['PUT /me/email'] = held.call;
      final c = await signedIn();
      final saving = session(c).updateEmail('new@example.com');
      await settle();
      await session(c).logOut();
      held.answers[0].complete(jsonResponse(meBody(profile: true)));
      await saving;
      expect(status(c), SessionStatus.signedOut);
    });
  });

  group('email renewal', () {
    test('a changed address survives a restart', () async {
      auth.onRenew = backend.renewToken;
      final c = await signedIn();
      await session(c).updateEmail('new@example.com');
      final restarted = await signedIn();
      expect(restarted.read(sessionProvider).user!.email, 'new@example.com');
    });

    test('the renewed address is shown and used for a reset', () async {
      // Auth0 stores addresses in lower case.
      auth.onRenew = () async => 'new@example.com';
      final c = await signedIn();
      await session(c).updateEmail('New@example.com');
      expect(c.read(sessionProvider).user!.email, 'new@example.com');
      await session(c).requestPasswordReset();
      expect(auth.resets, ['new@example.com']);
    });

    test('a failed renewal keeps the change', () async {
      auth.onRenew = () async => throw StateError('offline');
      final c = await signedIn();
      await session(c).updateEmail('new@example.com');
      expect(c.read(sessionProvider).user!.email, 'new@example.com');
      await session(c).saveProfile(c.read(sessionProvider).user!.profile!);
      expect(c.read(sessionProvider).user!.email, 'new@example.com');
    });

    test('a late renewal after logout is dropped', () async {
      final renewal = Completer<String?>();
      auth.onRenew = () => renewal.future;
      final c = await signedIn();
      final saving = session(c).updateEmail('new@example.com');
      await settle();
      await session(c).logOut();
      renewal.complete('new@example.com');
      await saving;
      expect(status(c), SessionStatus.signedOut);
    });
  });

  group('password reset', () {
    test('goes to the saved address', () async {
      final c = await signedIn();
      await session(c).requestPasswordReset();
      expect(auth.resets, ['panda@example.com']);
      await session(c).updateEmail('new@example.com');
      await session(c).requestPasswordReset();
      expect(auth.resets.last, 'new@example.com');
    });

    test('a failure has a plain message', () async {
      auth.resetError = StateError('boom');
      final c = await signedIn();
      await expectLater(
        session(c).requestPasswordReset(),
        throwsA(
          isA<ApiError>().having(
            (e) => e.message,
            'message',
            'Could not send the email. Try again.',
          ),
        ),
      );
    });

    test('only database logins have a password', () {
      expect(socialProvider('auth0|1'), isNull);
      expect(socialProvider('google-oauth2|1'), 'Google');
      expect(socialProvider('line|1'), 'Line');
      expect(socialProvider(''), 'your provider');
    });
  });

  group('delete account', () {
    test('deletes and logs out', () async {
      final c = await signedIn();
      await session(c).deleteAccount();
      expect(backend.deleted, isTrue);
      expect(auth.logOuts, 1);
      expect(status(c), SessionStatus.signedOut);
      expect(c.read(sessionProvider).notice, isNull);
      expect(c.read(privacyProvider).value, isNull);
    });

    test('the stored login is gone before the browser opens', () async {
      final c = await signedIn();
      await session(c).deleteAccount();
      // An app killed in the browser must not come back and recreate the user.
      expect(auth.storedAtLogOut, isNull);
    });

    test('a refused delete stays signed in', () async {
      backend.on['DELETE /me'] = (_) async =>
          jsonResponse({'error': 'Could not delete your account.'}, 502);
      final c = await signedIn();
      await expectLater(
        session(c).deleteAccount(),
        apiError('Could not delete your account.', 502),
      );
      expect(status(c), SessionStatus.signedIn);
      expect(auth.logOuts, 0);
      expect(auth.forgotten, 0);
      expect(await session(c).getApiAccessToken(), isNotEmpty);
    });

    test('a cancelled browser logout still ends the session', () async {
      auth.cancelLogOut = true;
      final c = await signedIn();
      await session(c).deleteAccount();
      expect(auth.forgotten, 1);
      expect(status(c), SessionStatus.signedOut);
      expect(c.read(sessionProvider).notice, isNull);
    });

    test('a failed browser logout ends the session and says so', () async {
      auth.logOutError = StateError('boom');
      final c = await signedIn();
      await session(c).deleteAccount();
      expect(auth.forgotten, 1);
      expect(status(c), SessionStatus.signedOut);
      expect(
        c.read(sessionProvider).notice,
        'Your account was deleted, but signing out of Auth0 failed.',
      );
    });

    test('twice at once deletes once', () async {
      final c = await signedIn();
      await Future.wait([
        session(c).deleteAccount(),
        session(c).deleteAccount(),
      ]);
      expect(backend.calls.where((call) => call == 'DELETE /me'), hasLength(1));
    });
  });

  group('unblock', () {
    Future<ProviderContainer> blockedAnn() async {
      backend.blocked.add('a');
      return signedIn();
    }

    List<String> deck(ProviderContainer c) => [
      for (final panda in c.read(deckProvider).available) panda.id,
    ];

    test('brings the panda back to Discover', () async {
      final c = await blockedAnn();
      expect(deck(c), ['b', 'c']);
      await c.read(matchesProvider.notifier).unblockPanda('a');
      await settle();
      expect(c.read(matchesProvider).blockedIds, isEmpty);
      expect(deck(c), ['a', 'b', 'c']);
    });

    test('a failed reload keeps the deck', () async {
      final c = await blockedAnn();
      backend.on['GET /discover'] = down;
      await c.read(matchesProvider.notifier).unblockPanda('a');
      await settle();
      expect(c.read(deckProvider).loadFailed, isFalse);
      expect(deck(c), ['b', 'c']);
    });

    test('a reload clears an earlier load error', () async {
      backend.on['GET /discover'] = down;
      final c = await blockedAnn();
      expect(c.read(deckProvider).loadFailed, isTrue);
      backend.on.remove('GET /discover');
      await c.read(matchesProvider.notifier).unblockPanda('a');
      await settle();
      expect(c.read(deckProvider).loadFailed, isFalse);
      expect(deck(c), ['a', 'b', 'c']);
    });

    test('a refusal puts it back on the list', () async {
      backend.on['DELETE /blocks/a'] = down;
      final c = await blockedAnn();
      final unblocking = c.read(matchesProvider.notifier).unblockPanda('a');
      expect(c.read(matchesProvider).unblockingIds, {'a'});
      await unblocking;
      expect(c.read(matchesProvider).unblockingIds, isEmpty);
      expect(c.read(matchesProvider).blockedIds, {'a'});
      expect(c.read(matchesProvider).safetyError, 'Nope.');
      expect(deck(c), ['b', 'c']);
    });

    test('twice at once asks once', () async {
      final c = await blockedAnn();
      final matches = c.read(matchesProvider.notifier);
      await Future.wait([matches.unblockPanda('a'), matches.unblockPanda('a')]);
      expect(
        backend.calls.where((call) => call == 'DELETE /blocks/a'),
        hasLength(1),
      );
    });
  });

  test('a failed plan load is told apart from loading', () async {
    backend.on['GET /me/subscription'] = down;
    final c = await signedIn();
    expect(c.read(planProvider).failed, isTrue);
    backend.on.remove('GET /me/subscription');
    c.read(subscriptionProvider.notifier).reload();
    await settle();
    expect(c.read(planProvider).failed, isFalse);
    expect(c.read(planProvider).subscription, isNotNull);
  });

  test('the boost counts down like the Expo app', () {
    final now = DateTime.utc(2026, 12, 24);
    Boost boost({Duration? active, Duration next = Duration.zero}) => (
      availableAt: now.add(next),
      activeUntil: active == null ? null : now.add(active),
    );
    expect(boostPhase(boost(), now).phase, BoostPhase.ready);
    expect(
      boostPhase(boost(active: const Duration(minutes: 5)), now).phase,
      BoostPhase.active,
    );
    expect(
      boostPhase(boost(next: const Duration(days: 2)), now).phase,
      BoostPhase.cooldown,
    );
    expect(formatCountdown(const Duration(minutes: 29, seconds: 5)), '29:05');
    expect(formatCountdown(const Duration(days: 2, hours: 4)), '2d 4h');
    expect(formatCountdown(const Duration(hours: 3, minutes: 7)), '3h 7m');
    expect(longDate(DateTime(2027, 1, 24)), '24 January 2027');
  });

  test('email check matches the backend', () {
    expect(isValidEmail('a@b.co'), isTrue);
    for (final bad in ['', 'a', 'a@b', 'a b@c.de', 'a@@b.co', 'a@b..co']) {
      expect(isValidEmail(bad), isFalse, reason: bad);
    }
    expect(isValidEmail('${'é' * 124}@b.co'), isTrue);
    expect(isValidEmail('${'é' * 125}@b.co'), isFalse);
  });
}
