import 'dart:convert';

import 'package:bamboo/models/settings.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  test('settings go both ways under the backend names', () async {
    final api = fakeApi(backend.handle);
    final privacy = await api.getPrivacy('t');
    await api.updatePrivacy({...privacy, PrivacyKey.paused: true}, 't');
    expect(jsonDecode(backend.sent('PUT /me/privacy').body), {
      'showDistance': true,
      'showStatus': true,
      'paused': true,
    });
    final notifications = await api.getNotificationSettings('t');
    await api.updateNotificationSettings(notifications, 't');
    expect(jsonDecode(backend.sent('PUT /me/notification-settings').body), {
      'newMatches': true,
      'messages': true,
      'superLikes': true,
      'earnings': true,
    });
  });

  test('email, note, unblock and delete call the right paths', () async {
    final api = fakeApi(backend.handle);
    expect((await api.updateEmail('a@b.co', 't')).email, 'a@b.co');
    expect((await api.setStatus(' Hi ', 't'))!.text, 'Hi');
    expect((await api.myStatus('t'))!.text, 'Hi');
    await api.unblock('a/b', 't');
    await api.deleteAccount('t');
    expect(backend.calls, containsAll(['PUT /me/email', 'DELETE /me']));
    expect(backend.requests[3].url.path, '/api/v1/blocks/a%2Fb');
  });

  test('errors and bad answers become ApiError', () async {
    final api = fakeApi(backend.handle);
    await expectLater(
      api.updateEmail('nope', 't'),
      apiError('Enter a valid email.', 400),
    );
    backend.on['GET /me/privacy'] = (_) async =>
        jsonResponse({'showDistance': true});
    backend.on['GET /me/status'] = (_) async => jsonResponse({'status': 1});
    backend.on['DELETE /me'] = (_) async =>
        jsonResponse({'error': 'Account deletion is not configured.'}, 503);
    await expectLater(
      api.getPrivacy('t'),
      apiError('The backend returned invalid settings.', 502),
    );
    await expectLater(
      api.myStatus('t'),
      apiError('The backend returned an invalid status.', 502),
    );
    await expectLater(
      api.deleteAccount('t'),
      apiError('Account deletion is not configured.', 503),
    );
  });
}
