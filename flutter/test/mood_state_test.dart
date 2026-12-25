import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/models/message.dart';
import 'package:bamboo/models/mood.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/earnings.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/mood.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/spend_ids.dart';
import 'package:bamboo/state/subscription.dart';
import 'package:bamboo/state/wallet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

late FakeBackend backend;

Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 5));

Future<ProviderContainer> signedIn() async {
  final c = ProviderContainer(
    overrides: [
      authClientProvider.overrideWithValue(FakeAuth(stored: userId)),
      apiClientProvider.overrideWithValue(fakeApi(backend.handle)),
    ],
  );
  addTearDown(c.dispose);
  c.listen(sessionProvider, (_, _) {});
  await settle();
  c.listen(moodProvider, (_, _) {});
  c.listen(walletProvider, (_, _) {});
  await settle();
  return c;
}

Future<http.Response> down(http.Request _) async =>
    jsonResponse({'error': 'Nope.'}, 500);

CommentDraft draft(String text, {Gift? gift, MoodComment? replyingTo}) =>
    (text: text, gif: null, gift: gift, replyingTo: replyingTo);

const comment = 'POST /mood/posts/p1/comments';
const like = 'PUT /mood/posts/p1/like';
const unlock = 'POST /mood/posts/p1/unlock';
const bamboo = Gift(kind: GiftKind.bamboo, count: 5);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    backend = FakeBackend();
    backend.addPost('p1');
  });

  MoodNotifier store(ProviderContainer c) => c.read(moodProvider.notifier);
  MoodPost post(ProviderContainer c) =>
      c.read(moodPostsProvider).firstWhere((p) => p.id == 'p1');
  PostComments thread(ProviderContainer c) =>
      c.read(moodCommentsProvider('p1'));
  int calls(String call) => backend.calls.where((c) => c == call).length;
  String clientId(http.Request r) =>
      (jsonDecode(r.body) as Map)['clientId'] as String;

  test('loads the feed, fails, and loads again', () async {
    backend.on['GET /mood/posts'] = down;
    final c = await signedIn();
    expect(c.read(moodProvider).status, MoodStatus.error);
    backend.on.clear();
    await store(c).reload();
    expect(c.read(moodProvider).status, MoodStatus.ready);
    expect(post(c).commentCount, 0);
  });

  test('a like shows at once and is taken back when refused', () async {
    final c = await signedIn();
    final answer = Completer<http.Response>();
    backend.on[like] = (_) => answer.future;
    final done = store(c).toggleLike('p1');
    expect((post(c).likedByMe, post(c).likeCount), (true, 1));
    answer.complete(jsonResponse({'error': 'Nope.'}, 500));
    await done;
    expect((post(c).likedByMe, post(c).likeCount), (false, 0));
    expect(c.read(moodProvider).likeFailed, {'p1'});
  });

  test('a failed like does not undo a newer tap', () async {
    final c = await signedIn();
    final first = Completer<http.Response>();
    backend.on[like] = (_) => first.future;
    final one = store(c).toggleLike('p1');
    final two = store(c).toggleLike('p1');
    final three = store(c).toggleLike('p1');
    await settle();
    // One at a time, so the server ends on the last tap.
    expect(calls(like), 1);
    backend.on.clear();
    first.complete(jsonResponse({'error': 'Nope.'}, 500));
    await Future.wait([one, two, three]);
    expect(calls(like), 3);
    expect(post(c).likedByMe, isTrue);
    expect(backend.postBody(backend.posts.single)['likedByMe'], isTrue);
    expect(c.read(moodProvider).likeFailed, isEmpty);
  });

  test('a read during a like keeps the tap on screen', () async {
    final c = await signedIn();
    final answer = Completer<http.Response>();
    backend.on[like] = (_) => answer.future;
    final done = store(c).toggleLike('p1');
    await store(c).reload();
    expect(post(c).likedByMe, isTrue);
    answer.complete(jsonResponse(backend.postBody(backend.posts.single)));
    await done;
  });

  test('an unlock charges once and opens the post', () async {
    backend.posts.single['coinPrice'] = 5;
    final c = await signedIn();
    expect(post(c).locked, isTrue);
    await store(c).unlock('p1');
    expect(post(c).locked, isFalse);
    expect(c.read(walletProvider)!.coins, 2);
    expect(c.read(moodProvider).unlocking, isEmpty);
  });

  test('a refused unlock says why', () async {
    backend.posts.single['coinPrice'] = 30;
    final c = await signedIn();
    await store(c).unlock('p1');
    expect(c.read(moodProvider).unlockErrors['p1'], 'Not enough coins.');
    expect(post(c).locked, isTrue);
  });

  test('an unlock that lost every answer shows the real balance', () async {
    backend.posts.single['coinPrice'] = 5;
    final c = await signedIn();
    backend.on[unlock] = (request) async {
      // Charged, but the answer never arrives.
      backend.wallet['coins'] = 2;
      backend.unlocked.add('p1');
      throw http.ClientException('dropped');
    };
    await store(c).unlock('p1');
    expect(calls(unlock), 2);
    expect(c.read(walletProvider)!.coins, 2);
    expect(post(c).locked, isFalse);
    expect(c.read(moodProvider).unlockErrors['p1'], isNotNull);
  });

  test('a plan change reads the posts again', () async {
    backend.posts.single['requiredTier'] = 'plus';
    final c = await signedIn();
    expect(post(c).locked, isTrue);
    backend.tier = 'plus';
    await c.read(subscriptionProvider.notifier).reload();
    await settle();
    expect(post(c).locked, isFalse);
  });

  test('blocking hides posts and comments, and reads again', () async {
    backend
      ..addPost('p2', creator: 'b')
      ..addComment('p1', 'from Ben');
    final c = await signedIn();
    c.listen(matchesProvider, (_, _) {});
    await store(c).loadComments('p1');
    await settle();
    final reads = calls('GET /mood/posts');
    c.read(matchesProvider.notifier).blockPanda('b');
    expect([for (final p in c.read(moodPostsProvider)) p.id], ['p1']);
    expect(thread(c).list, isEmpty);
    await settle();
    expect(calls('GET /mood/posts'), greaterThan(reads));
    expect(post(c).commentCount, 0);
  });

  test('a comment shows at once, then the stored one', () async {
    final c = await signedIn();
    final answer = Completer<http.Response>();
    backend.on[comment] = (_) => answer.future;
    final done = store(c).addComment('p1', draft('hi 😄'));
    expect(thread(c).list.single.local, isTrue);
    expect(thread(c).list.single.text, 'hi :happy:');
    expect(post(c).commentCount, 1);
    await settle();
    backend.on.clear();
    answer.complete(backend.handle(backend.sent(comment)));
    await done;
    expect(thread(c).list.single.local, isFalse);
  });

  test('a failed comment leaves its draft and reuses the clientId', () async {
    final c = await signedIn();
    // Stored and charged, but every answer is lost.
    backend.on[comment] = (request) async {
      backend.on.remove(comment);
      await backend.handle(request);
      backend.on[comment] = (_) async => throw http.ClientException('x');
      throw http.ClientException('dropped');
    };
    await store(c).addComment('p1', draft('take this', gift: bamboo));
    await settle();
    final first = clientId(backend.sent(comment));
    expect(thread(c).failed.single.draft.gift, bamboo);
    expect(thread(c).failed.single.message, contains('Could not reach'));
    // Read again: it was stored after all, and the wallet shows the charge.
    expect(thread(c).list.single.text, 'take this');
    expect(c.read(walletProvider)!.bamboo, 25);

    backend.on.clear();
    final again = thread(c).failed.single;
    store(c).takeFailed('p1');
    await store(c).addComment('p1', again.draft, retryOf: again);
    await settle();
    expect(clientId(backend.sent(comment)), first);
    expect(backend.wallet['bamboo'], 25);
    expect(backend.comments['p1'], hasLength(1));
    expect(thread(c).list, hasLength(1));
    expect(thread(c).failed, isEmpty);
  });

  test('an edited draft cannot charge its gift twice', () async {
    final c = await signedIn();
    backend.on[comment] = (request) async {
      backend.on.remove(comment);
      await backend.handle(request);
      backend.on[comment] = (_) async => throw http.ClientException('x');
      throw http.ClientException('dropped');
    };
    await store(c).addComment('p1', draft('first', gift: bamboo));
    await settle();
    backend.on.clear();
    final failed = thread(c).failed.single;
    store(c).takeFailed('p1');
    await store(c)
        .addComment('p1', draft('second', gift: bamboo), retryOf: failed);
    await settle();
    expect(backend.wallet['bamboo'], 25);
    expect(thread(c).list.single.text, 'first');
    // The new words come back, without the gift.
    expect(thread(c).failed.single.draft.text, 'second');
    expect(thread(c).failed.single.draft.gift, isNull);
  });

  test('a changed gift after an unclear send cannot charge again', () async {
    final c = await signedIn();
    backend.on[comment] = (request) async {
      backend.on.remove(comment);
      await backend.handle(request);
      backend.on[comment] = (_) async => throw http.ClientException('x');
      throw http.ClientException('dropped');
    };
    await store(c).addComment('p1', draft('for you', gift: bamboo));
    await settle();
    final first = clientId(backend.sent(comment));
    backend.on.clear();
    final failed = thread(c).failed.single;
    store(c).takeFailed('p1');
    const less = Gift(kind: GiftKind.bamboo, count: 4);
    await store(c)
        .addComment('p1', draft('for you', gift: less), retryOf: failed);
    await settle();
    expect(clientId(backend.sent(comment)), first);
    expect(backend.wallet['bamboo'], 25);
    expect(thread(c).list.single.gift!.count, 5);
    // Only the gift was changed: no words to give back, but it is said.
    expect(thread(c).failed.single.draft.text, isEmpty);
    expect(
      thread(c).failed.single.message,
      'Your earlier comment with this gift was posted.',
    );
  });

  // The next send is stored and charged, but no answer comes back.
  void loseNextAnswer() => backend.on[comment] = (request) async {
    backend.on.remove(comment);
    await backend.handle(request);
    backend.on[comment] = (_) async => throw http.ClientException('x');
    throw http.ClientException('dropped');
  };

  // The box takes the oldest draft back and sends it again.
  Future<void> resend(ProviderContainer c) async {
    final failed = thread(c).failed.first;
    store(c).takeFailed('p1');
    await store(c).addComment('p1', failed.draft, retryOf: failed);
  }

  test('two unclear gifts each keep their own clientId', () async {
    final c = await signedIn();
    final lost = Completer<void>();
    // Both are stored before either answer is lost.
    backend.on[comment] = (request) async {
      final on = backend.on.remove(comment)!;
      // `handle` looks `on` up at once, so it is back before the next send.
      final stored = backend.handle(request);
      backend.on[comment] = on;
      await stored;
      await lost.future;
      throw http.ClientException('dropped');
    };
    final a = store(c).addComment('p1', draft('a', gift: bamboo));
    final b = store(c).addComment('p1', draft('b', gift: bamboo));
    await settle();
    lost.complete();
    await a;
    await b;
    backend.on.clear();
    await resend(c);
    await resend(c);
    await settle();
    expect(backend.comments['p1'], hasLength(2));
    expect(backend.wallet['bamboo'], 20);
    expect(thread(c).failed, isEmpty);
  });

  test('a later gift without text is a new one', () async {
    final c = await signedIn();
    loseNextAnswer();
    await store(c).addComment('p1', draft('', gift: bamboo));
    await settle();
    backend.on.clear();
    await store(c).addComment('p1', draft('', gift: bamboo));
    await settle();
    expect(backend.comments['p1'], hasLength(2));
    expect(backend.wallet['bamboo'], 20);
  });

  test('an older read of the comments that answers last is dropped', () async {
    final c = await signedIn();
    const list = 'GET /mood/posts/p1/comments';
    final stale = Completer<http.Response>();
    backend.on[list] = (_) => stale.future;
    final old = store(c).loadComments('p1');
    await settle();
    backend.on.clear();
    backend.addComment('p1', 'new');
    await store(c).loadComments('p1');
    stale.complete(jsonResponse([]));
    await old;
    expect(thread(c).list.single.text, 'new');
  });

  test('a refused gift is taken back, and a later one is new', () async {
    final c = await signedIn();
    const many = Gift(kind: GiftKind.flute, count: 2);
    await store(c).addComment('p1', draft('', gift: many));
    expect(thread(c).list, isEmpty);
    expect(post(c).commentCount, 0);
    expect(thread(c).failed.single.message, "You don't have any flutes left.");
    final first = clientId(backend.sent(comment));
    await store(c).addComment('p1', draft('', gift: many));
    expect(clientId(backend.sent(comment)), isNot(first));
  });

  test('the same words twice are two comments', () async {
    final c = await signedIn();
    await Future.wait([
      store(c).addComment('p1', draft('yes')),
      store(c).addComment('p1', draft('yes')),
    ]);
    expect(backend.comments['p1'], hasLength(2));
    expect(thread(c).list, hasLength(2));
  });

  test('a load that races a send keeps the comment', () async {
    final c = await signedIn();
    final stale = Completer<http.Response>();
    const list = 'GET /mood/posts/p1/comments';
    backend.on[list] = (_) => stale.future;
    final load = store(c).loadComments('p1');
    await settle();
    await store(c).addComment('p1', draft('mine'));
    stale.complete(jsonResponse([]));
    await load;
    expect(thread(c).list.single.text, 'mine');
  });

  test('a comment like is taken back with a message', () async {
    final other = backend.addComment('p1', 'Hi');
    final c = await signedIn();
    await store(c).loadComments('p1');
    final id = other['id'] as String;
    backend.on['PUT /mood/comments/$id/like'] = down;
    await store(c).toggleCommentLike('p1', id);
    expect(thread(c).list.single.likedByMe, isFalse);
    expect(thread(c).likeError, isNotEmpty);
  });

  test('a refused load of comments keeps its message', () async {
    backend.posts.single['coinPrice'] = 30;
    final c = await signedIn();
    await store(c).loadComments('p1');
    expect(thread(c).loadError, 'Unlock this post to see its comments.');
  });

  test('a published post comes first', () async {
    final c = await signedIn();
    await store(c)
        .createPost(Uint8List.fromList([0xff, 0xd8, 0xff]), caption: 'new');
    expect(c.read(moodPostsProvider).first.caption, 'new');
    expect(c.read(moodProvider).created, 1);
  });

  test('a refused delete brings the post back where it was', () async {
    backend
      ..addPost('mine', creator: 'me')
      ..addPost('p3');
    final c = await signedIn();
    backend.on['DELETE /mood/posts/mine'] = down;
    final done = store(c).deletePost('mine');
    expect(c.read(moodPostsProvider), hasLength(2));
    await expectLater(done, apiError('Nope.', 500));
    expect(
      [for (final p in c.read(moodPostsProvider)) p.id],
      ['p1', 'mine', 'p3'],
    );
    backend.on.clear();
    await store(c).deletePost('mine');
    await store(c).reload();
    expect(c.read(moodPostsProvider), hasLength(2));
  });

  test('a feed read from before a saved like does not undo it', () async {
    final c = await signedIn();
    final stale = jsonResponse([backend.postBody(backend.posts.single)]);
    final answer = Completer<http.Response>();
    backend.on['GET /mood/posts'] = (_) => answer.future;
    final read = store(c).reload();
    await settle();
    await store(c).toggleLike('p1');
    answer.complete(stale);
    await read;
    expect((post(c).likedByMe, post(c).likeCount), (true, 1));
  });

  test('comments read before a saved like do not undo it', () async {
    final id = backend.addComment('p1', 'Hi')['id'] as String;
    final c = await signedIn();
    await store(c).loadComments('p1');
    const list = 'GET /mood/posts/p1/comments';
    final stale = backend.handle(http.Request('GET', Uri.parse('x:$list')));
    final answer = Completer<http.Response>();
    backend.on[list] = (_) => answer.future;
    final read = store(c).loadComments('p1');
    await settle();
    await store(c).toggleCommentLike('p1', id);
    answer.complete(
      jsonResponse([
        {
          'id': id,
          'postId': 'p1',
          'authorId': 'b',
          'text': 'Hi',
          'createdAt': '2026-12-24T08:00:00Z',
          'likeCount': 0,
          'likedByMe': false,
        },
      ]),
    );
    await stale;
    await read;
    expect(thread(c).list.single.likedByMe, isTrue);
    expect(thread(c).list.single.likeCount, 1);
  });

  test('the count is right after an unclear send that was stored', () async {
    final c = await signedIn();
    backend.on[comment] = (request) async {
      backend.on.remove(comment);
      await backend.handle(request);
      // The resend is lost too.
      backend.on[comment] = (_) async => throw http.ClientException('x');
      throw http.ClientException('dropped');
    };
    await store(c).addComment('p1', draft('stored'));
    await settle();
    backend.on.clear();
    expect(thread(c).list, hasLength(1));
    expect(post(c).commentCount, 1);
    // Sending it again from the box finds the stored one.
    final failed = thread(c).failed.single;
    store(c).takeFailed('p1');
    await store(c).addComment('p1', failed.draft, retryOf: failed);
    await settle();
    expect(thread(c).list, hasLength(1));
    expect(post(c).commentCount, 1);
  });

  test('earnings are read again after publishing and deleting', () async {
    final c = await signedIn();
    c.listen(earningsProvider, (_, _) {});
    await settle();
    const earnings = 'GET /me/earnings';
    expect(calls(earnings), 1);
    await store(c).createPost(
      Uint8List.fromList([0xff, 0xd8, 0xff]),
      caption: 'new',
      coinPrice: 5,
    );
    await settle();
    expect(calls(earnings), 2);
    expect(c.read(earningsProvider).value!.posts, hasLength(1));
    await store(c).deletePost(c.read(moodPostsProvider).first.id);
    await settle();
    expect(calls(earnings), 3);
    expect(c.read(earningsProvider).value!.posts, isEmpty);
  });

  test('a 401 does not say whether a spend was charged', () {
    expect(isUnclear(const ApiError('x', status: 401)), isTrue);
    expect(isUnclear(const ApiError('x', status: 400)), isFalse);
  });

  test('answers after logout are dropped', () async {
    final c = await signedIn();
    final feed = Completer<http.Response>();
    final sent = Completer<http.Response>();
    backend.on['GET /mood/posts'] = (_) => feed.future;
    backend.on[comment] = (_) => sent.future;
    final load = store(c).reload();
    final send = store(c).addComment('p1', draft('late'));
    await settle();
    await c.read(sessionProvider.notifier).logOut();
    await settle();
    feed.complete(jsonResponse([backend.postBody(backend.posts.single)]));
    sent.complete(jsonResponse({'error': 'Nope.'}, 500));
    await Future.wait([load, send]);
    expect(c.read(moodProvider).posts, isNull);
    expect(c.read(moodProvider).comments, isEmpty);
  });

  test('earnings load, and the wallet catches up', () async {
    backend.earned = 12;
    final c = await signedIn();
    backend.wallet['coins'] = 19;
    c.listen(earningsProvider, (_, _) {});
    await settle();
    expect(c.read(earningsProvider).value!.totalCoins, 12);
    expect(c.read(walletProvider)!.coins, 19);
    backend.on['GET /me/earnings'] = down;
    c.read(earningsProvider.notifier).reload();
    await settle();
    expect(c.read(earningsProvider).failed, isTrue);
  });
}
