import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/models/message.dart';
import 'package:bamboo/models/mood.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/earnings.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/mood.dart';
import 'package:bamboo/state/session.dart';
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
    expect(thread(c).failed!.draft.gift, bamboo);
    expect(thread(c).failed!.message, contains('Could not reach'));
    // Read again: it was stored after all, and the wallet shows the charge.
    expect(thread(c).list.single.text, 'take this');
    expect(c.read(walletProvider)!.bamboo, 25);

    backend.on.clear();
    await store(c).addComment('p1', thread(c).failed!.draft);
    await settle();
    expect(clientId(backend.sent(comment)), first);
    expect(backend.wallet['bamboo'], 25);
    expect(backend.comments['p1'], hasLength(1));
    expect(thread(c).list, hasLength(1));
    expect(thread(c).failed, isNull);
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
    await store(c).addComment('p1', draft('second', gift: bamboo));
    await settle();
    expect(backend.wallet['bamboo'], 25);
    expect(thread(c).list.single.text, 'first');
    // The new words come back, without the gift.
    expect(thread(c).failed!.draft.text, 'second');
    expect(thread(c).failed!.draft.gift, isNull);
  });

  test('a refused gift is taken back and gets a new clientId', () async {
    final c = await signedIn();
    const many = Gift(kind: GiftKind.flute, count: 2);
    await store(c).addComment('p1', draft('', gift: many));
    expect(thread(c).list, isEmpty);
    expect(post(c).commentCount, 0);
    expect(thread(c).failed!.message, "You don't have any flutes left.");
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
