import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/logic/filters.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/models/user.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

final jpeg = Uint8List.fromList([0xff, 0xd8, 0xff, 1, 2]);

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  test('sends the token and timezone on every call', () async {
    final api = fakeApi(backend.handle);
    await api.discover('t');
    await api.pass('a/b', 't');
    await api.undo('a', 't');
    await api.block('a', 't');
    await api.like('a', 't', superLike: true);
    await api.deletePhoto('p 1', 't');
    expect(backend.calls, [
      'GET /discover',
      'POST /discover/a%2Fb/pass',
      'POST /discover/a/undo',
      'POST /blocks',
      'POST /discover/a/like',
      'DELETE /me/photos/p%201',
    ]);
    for (final request in backend.requests) {
      expect(request.headers['Authorization'], 'Bearer t');
      expect(request.headers['X-Timezone'], 'Europe/Paris');
    }
    expect(jsonDecode(backend.sent('POST /blocks').body), {'pandaId': 'a'});
    final like = backend.sent('POST /discover/a/like');
    expect(like.headers['Content-Type'], startsWith('application/json'));
    expect(jsonDecode(like.body), {'superLike': true});
  });

  test('saves preferences and a profile as Expo sends them', () async {
    final api = fakeApi(backend.handle);
    await api.updatePreferences(defaultFilters, 't');
    expect(jsonDecode(backend.sent('PUT /me/preferences').body), {
      'minAge': 18,
      'maxAge': 99,
      'maxDistanceKm': null,
      'interests': <String>[],
    });
    await api.updateProfile(
      const UserProfile(
        name: 'Bao',
        age: 24,
        bio: 'Hi',
        photos: [Photo(id: 'p', url: 'u', thumbUrl: 't', alt: 'a')],
        interests: ['tea', 'naps', 'gym'],
        location: 'Chengdu',
        coords: (lat: 1, lng: 2),
      ),
      't',
    );
    expect(jsonDecode(backend.sent('PUT /me/profile').body), {
      'name': 'Bao',
      'age': 24,
      'bio': 'Hi',
      'photos': [
        {'id': 'p', 'url': 'u', 'thumbUrl': 't', 'alt': 'a', 'source': 'user'},
      ],
      'interests': ['tea', 'naps', 'gym'],
      'location': 'Chengdu',
      'coords': {'lat': 1, 'lng': 2},
    });
  });

  test('uploads with the type the bytes have', () async {
    final api = fakeApi(backend.handle);
    final types = {
      'jpeg': jpeg,
      'png': Uint8List.fromList([0x89, 0x50, 0x4e, 0x47, 0]),
      'webp': Uint8List.fromList(utf8.encode('RIFF....WEBPx')),
    };
    for (final MapEntry(key: type, value: bytes) in types.entries) {
      await api.uploadPhoto(bytes, 't');
      final sent = backend.sent('POST /me/photos');
      expect(sent.headers['content-type'], startsWith('multipart/form-data'));
      final body = latin1.decode(sent.bodyBytes);
      expect(body, contains('name="photo"'));
      expect(body, contains('content-type: image/$type'));
    }
    backend.requests.clear();
    await expectLater(
      api.uploadPhoto(Uint8List.fromList(utf8.encode('....ftypheic')), 't'),
      apiError('Use a JPEG, PNG or WebP photo.', 400),
    );
    expect(backend.calls, isEmpty);
  });

  test('reads a plan limit as a perk', () async {
    backend.on['POST /discover/a/like'] = (_) async => jsonResponse({
      'error': 'No likes left today.',
      'code': 'limit_reached',
      'perk': 'likes',
    }, 429);
    try {
      await fakeApi(backend.handle).like('a', 't');
      fail('expected an error');
    } on ApiError catch (error) {
      expect(limitPerk(error), Perk.likes);
    }
    expect(limitPerk(const ApiError('x')), isNull);
  });

  test('refuses bodies of the wrong shape', () async {
    final api = fakeApi((_) async => jsonResponse({'nope': true}));
    await expectLater(
      api.discover('t'),
      apiError('The backend returned invalid profiles.', 502),
    );
    await expectLater(
      api.like('a', 't'),
      apiError('The backend returned an invalid match.', 502),
    );
    await expectLater(
      api.getSubscription('t'),
      apiError('The backend returned an invalid subscription.', 502),
    );
    await expectLater(
      api.getWallet('t'),
      apiError('The backend returned an invalid wallet.', 502),
    );
  });

  test('gives an upload longer than other calls', () async {
    Future<http.Response> slow(http.Request request) async {
      await Future<void>.delayed(const Duration(milliseconds: 30));
      return backend.handle(request);
    }

    final api = fakeApi(slow);
    expect(api.uploadTimeout, greaterThan(api.timeout));
    await api.uploadPhoto(jpeg, 't');
  });
}
