import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/logic/gifs_klipy.dart';
import 'package:bamboo/models/message.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

const gif = Gif(
  id: '1',
  previewUrl: 'https://static.klipy.com/p.gif',
  url: 'https://static.klipy.com/a.gif',
  width: 200,
  height: 100,
  title: 'Panda',
);

void main() {
  late FakeBackend backend;
  setUp(() {
    backend = FakeBackend();
    backend.addMatch('a');
  });

  test('reads matches with their panda', () async {
    backend.addMessage('m-a', 'hi');
    final matches = await fakeApi(backend.handle).listMatches('t');
    expect(matches.single.lastMessage, 'hi');
    expect(matches.single.unreadCount, 1);
    expect(matches.single.panda!.name, 'Ann');
    expect(backend.requests.single.headers['X-Timezone'], 'Europe/Paris');
  });

  test('reads an empty or null list as none', () async {
    for (final body in ['[]', 'null']) {
      final api = fakeApi((_) async => http.Response(body, 200));
      expect(await api.listMatches('t'), isEmpty);
      expect(await api.listBlocks('t'), isEmpty);
      expect(await api.listMessages('m', 't', userId: userId), isEmpty);
    }
  });

  test('refuses a body of the wrong shape', () async {
    final api = fakeApi(
      (_) async => jsonResponse([
        {'id': 1},
      ]),
    );
    await expectLater(
      api.listMatches('t'),
      apiError('The backend returned invalid matches.', 502),
    );
    await expectLater(
      api.listMessages('m', 't', userId: userId),
      apiError('The backend returned invalid messages.', 502),
    );
  });

  test('sends a message and maps my id to me', () async {
    final api = fakeApi(backend.handle);
    final sent = await api.sendMessage(
      'm-a',
      't',
      userId: userId,
      clientId: 'c1',
      text: 'hi',
      gif: gif,
    );
    expect(sent.sender, Message.me);
    expect(sent.gif!.title, 'Panda');
    expect(jsonDecode(backend.sent('POST /matches/m-a/messages').body), {
      'text': 'hi',
      'clientId': 'c1',
      'gif': {'url': gif.url, 'width': 200, 'height': 100, 'title': 'Panda'},
    });
  });

  test('passes on since, and uploads a chat photo', () async {
    final api = fakeApi(backend.handle);
    final first = backend.addMessage('m-a', 'one');
    backend.addMessage('m-a', 'two');
    final newer = await api.listMessages(
      'm-a',
      't',
      userId: userId,
      since: DateTime.parse(first['sentAt'] as String),
    );
    expect(newer.map((m) => m.text), ['two']);
    final photo = await api.uploadChatPhoto(
      'm-a',
      Uint8List.fromList([0xff, 0xd8, 0xff]),
      't',
    );
    expect((photo.width, photo.height), (4, 3));
    await expectLater(
      api.uploadChatPhoto('m-a', Uint8List.fromList([1, 2]), 't'),
      apiError('Use a JPEG, PNG or WebP photo.', 400),
    );
  });

  test('accepts 204 for read, delete, block and report', () async {
    final api = fakeApi(backend.handle);
    await api.markMatchRead('m-a', 't');
    await api.deleteMatch('m-a', 't');
    await api.block('b', 't');
    await api.reportPanda('c', 'Other', 't', details: 'x');
    expect(jsonDecode(backend.sent('POST /reports').body), {
      'pandaId': 'c',
      'reason': 'Other',
      'details': 'x',
    });
    await expectLater(
      api.deleteMatch('m-a', 't'),
      apiError('This chat no longer exists.', 404),
    );
  });

  test('tells whether GIFs are on, and throws when nobody knows', () async {
    expect(await fakeApi(backend.handle).gifsEnabled('t'), isTrue);
    backend.gifsConfigured = false;
    expect(await fakeApi(backend.handle).gifsEnabled('t'), isFalse);
    await expectLater(
      fakeApi((_) async => throw http.ClientException('down')).gifsEnabled('t'),
      apiError('Could not reach the backend. Check your connection.', 503),
    );
    await expectLater(
      fakeApi((_) async => jsonResponse({'error': 'x'}, 502)).gifsEnabled('t'),
      apiError('x', 502),
    );
  });

  test('searches GIFs without a customer, dropping unusable ones', () async {
    backend.gifs = [
      {
        'id': '1',
        'previewUrl': gif.previewUrl,
        'url': gif.url,
        'width': 200,
        'height': 100,
      },
      {
        'id': '2',
        'previewUrl': 'https://evil.example/p',
        'url': gif.url,
        'width': 1,
        'height': 1,
      },
    ];
    final found = await fakeApi(backend.handle).searchGifs(' red panda ', 't');
    expect(found.map((g) => g.id), ['1']);
    expect(backend.requests.single.url.queryParameters, {'q': 'red panda'});
  });
}
