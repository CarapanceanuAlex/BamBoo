import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/models/message.dart';
import 'package:bamboo/models/mood.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

const unreachable = 'Could not reach the backend. Check your connection.';
final jpeg = Uint8List.fromList([0xff, 0xd8, 0xff]);

void main() {
  late FakeBackend backend;
  setUp(() => backend = FakeBackend());

  test('reads photo and video posts with their locks', () async {
    backend
      ..addPost('p1', coinPrice: 15, requiredTier: 'plus')
      ..addPost('p2', video: {'provider': 'youtube', 'videoId': 'abc'})
      ..addPost(
        'p3',
        video: {'provider': 'facebook', 'href': 'https://f', 'source': 'S'},
      );
    final posts = await fakeApi(backend.handle).listMoodPosts('t');
    expect(posts.first.locked, isTrue);
    expect(posts.first.requiredTier, TierId.plus);
    expect(posts.first.coinPrice, 15);
    // A locked photo comes without its links.
    expect((posts.first.media as PhotoMedia).photo.url, isEmpty);
    expect(posts.first.panda!.name, 'Ann');
    expect((posts[1].media as VideoMedia).video, isA<YouTubeVideo>());
    expect(((posts[2].media as VideoMedia).video as FacebookVideo).source, 'S');
  });

  test('refuses anything else as a feed or a post', () async {
    Future<Object?> feed(Object? body) =>
        fakeApi((_) async => jsonResponse(body)).listMoodPosts('t');
    await expectLater(
      feed({}),
      apiError('The backend returned an invalid feed.', 502),
    );
    backend.addPost('p1');
    final good = backend.postBody(backend.posts.single);
    for (final broken in [
      {...good, 'locked': 'no'},
      {...good, 'requiredTier': 'free'},
      {
        ...good,
        'media': {
          'kind': 'video',
          'video': {'provider': 'vimeo'},
        },
      },
    ]) {
      await expectLater(
        feed([broken]),
        apiError('The backend returned an invalid feed.', 502),
      );
    }
    await expectLater(
      fakeApi((_) async => jsonResponse({'sharePercent': 80})).getEarnings('t'),
      apiError('The backend returned invalid earnings.', 502),
    );
  });

  test('publishes the photo with its caption and paywall as fields', () async {
    final post = await fakeApi(backend.handle).createMoodPost(
      jpeg,
      't',
      caption: '  Tea time  ',
      coinPrice: 30,
      requiredTier: TierId.premium,
    );
    expect(post.mine, isTrue);
    expect(post.caption, 'Tea time');
    expect(post.coinPrice, 30);
    expect(post.requiredTier, TierId.premium);
    final sent = backend.sent('POST /mood/posts');
    expect(sent.headers['content-type'], startsWith('multipart/form-data'));
  });

  test('shows the server message for a refused post', () async {
    await expectLater(
      fakeApi(backend.handle)
          .createMoodPost(jpeg, 't', caption: '', coinPrice: 7),
      apiError('A price is 5 to 100 coins, in steps of 5.', 400),
    );
  });

  test(
    'asks again for an unlock whose answer was lost, charging once',
    () async {
      backend
        ..wallet['coins'] = 20
        ..addPost('p1', coinPrice: 15);
      var lost = true;
      final api = fakeApi((request) async {
        final answer = await backend.handle(request);
        if (lost) {
          lost = false;
          throw http.ClientException('dropped');
        }
        return answer;
      });
      expect((await api.unlockMoodPost('p1', 't')).coins, 5);
      expect(backend.requests, hasLength(2));
      expect(backend.wallet['coins'], 5);
    },
  );

  test('does not ask again after a refused unlock', () async {
    backend.addPost('p1', coinPrice: 15);
    await expectLater(
      fakeApi(backend.handle).unlockMoodPost('p1', 't'),
      apiError('Not enough coins.', 400),
    );
    expect(backend.requests, hasLength(1));
  });

  test('sends a comment with its clientId, gift and reply target', () async {
    backend.addPost('p1');
    final first = backend.addComment('p1', 'Hi');
    final api = fakeApi(backend.handle);
    final saved = await api.addMoodComment(
      'p1',
      't',
      clientId: 'k1',
      text: 'Yo',
      gift: const Gift(kind: GiftKind.bamboo, count: 2),
      replyTo: first['id'] as String,
    );
    expect(jsonDecode(backend.sent('POST /mood/posts/p1/comments').body), {
      'text': 'Yo',
      'gift': {'kind': 'bamboo', 'count': 2},
      'replyTo': first['id'],
      'clientId': 'k1',
    });
    expect(saved.mine, isTrue);
    expect(saved.parentId, first['id']);
    expect(saved.replyToAuthorId, 'b');
    final again = await api.addMoodComment(
      'p1',
      't',
      clientId: 'k1',
      text: 'Yo',
    );
    expect(again.id, saved.id);
    expect(backend.wallet['bamboo'], 28);
  });

  test('likes, lists comments and deletes', () async {
    backend.addPost('p1', creator: 'me');
    final c = backend.addComment('p1', 'Hi');
    final api = fakeApi(backend.handle);
    expect((await api.setMoodPostLiked('p1', true, 't')).likeCount, 1);
    await api.setMoodCommentLiked(c['id'] as String, true, 't');
    final list = await api.listMoodComments('p1', 't');
    expect(list.single.likedByMe, isTrue);
    expect(list.single.author!.name, 'Ben');
    await api.deleteMoodPost('p1', 't');
    await expectLater(
      api.listMoodComments('p1', 't'),
      apiError('Post not found.', 404),
    );
    await expectLater(
      fakeApi((_) async => throw http.ClientException('x')).listMoodPosts('t'),
      apiError(unreachable, 503),
    );
  });
}
