import 'dart:async';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/session.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

ProviderContainer container(FakeAuth? auth, [ApiClient? api]) {
  final result = ProviderContainer(
    overrides: [
      authClientProvider.overrideWithValue(auth),
      apiClientProvider.overrideWithValue(
        api ?? fakeApi((_) async => jsonResponse(meBody(profile: true))),
      ),
    ],
  );
  addTearDown(result.dispose);
  result.listen(sessionProvider, (_, _) {});
  return result;
}

// Lets the fake futures run.
Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 1));

void main() {
  SessionStatus status(ProviderContainer c) => c.read(sessionProvider).status;
  SessionNotifier notifier(ProviderContainer c) =>
      c.read(sessionProvider.notifier);

  test('restores a stored session', () async {
    final c = container(FakeAuth(stored: userId));
    expect(status(c), SessionStatus.loading);
    await settle();
    expect(status(c), SessionStatus.signedIn);
    expect(c.read(sessionProvider).ready, isTrue);
  });

  test('is signed out without a stored session or configuration', () async {
    final c = container(FakeAuth());
    await settle();
    expect(status(c), SessionStatus.signedOut);
    expect(status(container(null)), SessionStatus.signedOut);
  });

  test('a cancelled login stays signed out', () async {
    final auth = FakeAuth()..loginResult = null;
    final c = container(auth);
    await settle();
    expect(await notifier(c).logIn(signUp: true), isFalse);
    expect(auth.signUps, [true]);
    expect(status(c), SessionStatus.signedOut);
  });

  test('a failed login throws a friendly error', () async {
    final c = container(FakeAuth()..error = StateError('boom'));
    await settle();
    await expectLater(
      notifier(c).logIn(),
      throwsA(
        isA<ApiError>().having(
          (e) => e.message,
          'message',
          'Could not log in. Try again.',
        ),
      ),
    );
  });

  test('a failed profile load can be retried', () async {
    var up = false;
    final c = container(
      FakeAuth(),
      fakeApi((_) async {
        if (!up) throw http.ClientException('down');
        return jsonResponse(meBody());
      }),
    );
    await settle();
    expect(await notifier(c).logIn(), isTrue);
    await settle();
    expect(status(c), SessionStatus.error);

    up = true;
    await notifier(c).retry();
    expect(status(c), SessionStatus.signedIn);
    expect(c.read(sessionProvider).ready, isFalse);
  });

  test('an unconfigured backend ends in an error, not a spinner', () async {
    final c = container(
      FakeAuth(stored: userId),
      fakeApi((_) async => fail('no request expected'), baseUrl: ''),
    );
    await settle();
    expect(status(c), SessionStatus.error);
  });

  test('a stored login that cannot be renewed is signed out', () async {
    final c = container(FakeAuth(stored: userId)..expired = true);
    await settle();
    expect(status(c), SessionStatus.signedOut);
  });

  test('logs out, unless the user cancels', () async {
    final auth = FakeAuth(stored: userId)..cancelLogOut = true;
    final c = container(auth);
    await settle();
    await notifier(c).logOut();
    expect(status(c), SessionStatus.signedIn);

    auth.cancelLogOut = false;
    await notifier(c).logOut();
    expect(status(c), SessionStatus.signedOut);
    await expectLater(
      notifier(c).getApiAccessToken(),
      throwsA(isA<ApiError>().having((e) => e.status, 'status', 401)),
    );
  });

  test('drops a profile that arrives after logout', () async {
    final answer = Completer<http.Response>();
    final c = container(
      FakeAuth(stored: userId),
      fakeApi((_) => answer.future),
    );
    await settle();
    await notifier(c).logOut();
    answer.complete(jsonResponse(meBody(profile: true)));
    await settle();
    expect(status(c), SessionStatus.signedOut);
  });
}
