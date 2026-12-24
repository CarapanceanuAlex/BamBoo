import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

void main() {
  test('sends the Auth0 token to the current-user endpoint', () async {
    late http.Request sent;
    final api = fakeApi((request) async {
      sent = request;
      return jsonResponse(meBody());
    }, baseUrl: ' http://localhost:8080/ ');

    final user = await api.getMe('test-access-token', userId);

    expect(user.id, userId);
    expect(user.profile, isNull);
    expect(sent.url.toString(), 'http://localhost:8080/api/v1/me');
    expect(sent.headers['Authorization'], 'Bearer test-access-token');
  });

  test('reads a finished profile', () async {
    final api = fakeApi((_) async => jsonResponse(meBody(profile: true)));
    final user = await api.getMe('t', userId);
    expect(user.profile!.name, 'Bao');
    expect(user.profile!.photos.single.id, 'p1');
    expect(user.profile!.coords, isNull);
  });

  test('keeps the backend error message and status', () async {
    final api = fakeApi(
      (_) async => jsonResponse({'error': 'You are not logged in.'}, 401),
    );
    await expectLater(
      api.getMe('expired', userId),
      apiError('You are not logged in.', 401),
    );
  });

  test('reads a plan limit', () async {
    final api = fakeApi(
      (_) async => jsonResponse({
        'error': 'No likes left today.',
        'code': 'limit_reached',
        'perk': 'likes',
      }, 429),
    );
    await expectLater(
      api.getJson('/x', 't'),
      throwsA(
        isA<ApiError>()
            .having((e) => e.code, 'code', 'limit_reached')
            .having((e) => e.perk, 'perk', Perk.likes),
      ),
    );
  });

  test('ignores an unknown perk', () async {
    final api = fakeApi(
      (_) async => jsonResponse({
        'error': 'No.',
        'code': 'limit_reached',
        'perk': 'teleport',
      }, 429),
    );
    await expectLater(
      api.getJson('/x', 't'),
      throwsA(isA<ApiError>().having((e) => e.code, 'code', isNull)),
    );
  });

  test('handles answers that are not JSON', () async {
    await expectLater(
      fakeApi((_) async => http.Response('<html>', 200)).getJson('/x', 't'),
      apiError('The backend returned an invalid response.', 200),
    );
    await expectLater(
      fakeApi((_) async => http.Response('Bad gateway', 502))
          .getJson('/x', 't'),
      apiError('The backend request failed.', 502),
    );
  });

  test('turns a network failure into a friendly error', () async {
    final api = fakeApi((_) async => throw http.ClientException('refused'));
    await expectLater(
      api.getJson('/x', 't'),
      apiError('Could not reach the backend. Check your connection.', 503),
    );
  });

  test('refuses to call without a base URL or token', () async {
    Never never(Object _) => fail('no request expected');
    await expectLater(
      fakeApi((r) async => never(r), baseUrl: '').getJson('/x', 't'),
      apiError('The backend URL is not configured.', 503),
    );
    await expectLater(
      fakeApi((r) async => never(r)).getJson('/x', null),
      apiError('You are not logged in.', 401),
    );
  });

  test('rejects another user or a broken account', () async {
    for (final body in [
      meBody(id: 'auth0|another-user'),
      {'id': userId},
    ]) {
      await expectLater(
        fakeApi((_) async => jsonResponse(body)).getMe('t', userId),
        apiError('The backend returned an invalid account.', 502),
      );
    }
  });

  test('shows only ApiError text to users', () {
    expect(userMessage(const ApiError('Nope.')), 'Nope.');
    expect(userMessage(StateError('x')), 'Something went wrong. Try again.');
  });
}
