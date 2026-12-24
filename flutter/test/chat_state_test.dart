import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/models/message.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/chats.dart';
import 'package:bamboo/state/discover.dart';
import 'package:bamboo/state/gifs.dart';
import 'package:bamboo/state/likes.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/pandas.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/wallet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

late FakeBackend backend;

Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 5));

Future<ProviderContainer> signedIn([FakeAuth? auth]) async {
  final c = ProviderContainer(
    overrides: [
      authClientProvider.overrideWithValue(auth ?? FakeAuth(stored: userId)),
      apiClientProvider.overrideWithValue(fakeApi(backend.handle)),
    ],
  );
  addTearDown(c.dispose);
  c.listen(sessionProvider, (_, _) {});
  await settle();
  c.listen(matchesProvider, (_, _) {});
  c.listen(chatsProvider, (_, _) {});
  await settle();
  return c;
}

Future<http.Response> down(http.Request _) async =>
    jsonResponse({'error': 'Nope.'}, 500);

const send = 'POST /matches/m-a/messages';

void main() {
  // The plan store listens for the app coming back.
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    backend = FakeBackend();
    backend.addMatch('a');
  });

  Matches matches(ProviderContainer c) => c.read(matchesProvider);
  MatchesNotifier store(ProviderContainer c) =>
      c.read(matchesProvider.notifier);
  ChatsNotifier chats(ProviderContainer c) => c.read(chatsProvider.notifier);
  Chat chat(ProviderContainer c) =>
      c.read(chatsProvider)['m-a'] ?? const Chat();
  List<String> texts(ProviderContainer c) => [
    for (final m in chat(c).messages) m.text,
  ];
  int calls(String call) => backend.calls.where((c) => c == call).length;
  Map<String, dynamic> body(http.Request r) =>
      jsonDecode(r.body) as Map<String, dynamic>;

  test('loads matches, blocks and the pandas they carry', () async {
    backend.blocked.add('z');
    final c = await signedIn();
    expect(matches(c).status, MatchesStatus.ready);
    expect(matches(c).matches.single.id, 'm-a');
    expect(matches(c).blockedIds, {'z'});
    expect(c.read(pandasProvider)['a']!.name, 'Ann');
  });

  test('a failed load can be tried again', () async {
    backend.on['GET /blocks'] = down;
    final c = await signedIn();
    expect(matches(c).status, MatchesStatus.error);
    backend.on.remove('GET /blocks');
    await store(c).reload();
    expect(matches(c).status, MatchesStatus.ready);
  });

  test('shows a message at once, then the stored one', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    final answer = Completer<http.Response>();
    backend.on[send] = (_) => answer.future;
    chats(c).sendMessage('m-a', text: 'hi');
    expect(chat(c).messages.single.status, MessageStatus.sending);
    expect(matches(c).match('m-a')!.lastMessage, 'hi');
    await settle();
    backend.on.remove(send);
    answer.complete(backend.handle(backend.sent(send)));
    await settle();
    expect(chat(c).messages.single.status, MessageStatus.sent);
    expect(chat(c).messages.single.id, startsWith('s'));
    // Ann is a real user: no reply is asked for.
    expect(backend.calls, isNot(contains('POST /matches/m-a/reply')));
  });

  test('a retry reuses the clientId and stores nothing twice', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    // Stored, but the answer is lost.
    backend.on[send] = (request) async {
      backend.on.remove(send);
      await backend.handle(request);
      throw http.ClientException('lost');
    };
    chats(c).sendMessage('m-a', text: 'hi');
    await settle();
    final failed = chat(c).messages.single;
    expect(failed.status, MessageStatus.failed);
    expect(failed.error, 'Could not reach the backend. Check your connection.');

    chats(c).retryMessage('m-a', failed.id);
    // A second tap while it is on its way does nothing.
    chats(c).retryMessage('m-a', failed.id);
    await settle();
    final sends = [
      for (final r in backend.requests)
        if (r.method == 'POST' && r.url.path.endsWith('/messages')) body(r),
    ];
    expect(sends.map((b) => b['clientId']).toSet(), {failed.id});
    expect(backend.messages['m-a'], hasLength(1));
    expect(chat(c).messages.single.status, MessageStatus.sent);
  });

  // The send is stored but its answer never arrives.
  void loseNextAnswer() => backend.on[send] = (request) async {
    backend.on.remove(send);
    await backend.handle(request);
    throw http.ClientException('lost');
  };

  test('a failed message survives an identical stored one', () async {
    backend.addMessage('m-a', 'hi', sender: userId);
    final c = await signedIn();
    backend.on[send] = down;
    chats(c).sendMessage('m-a', text: 'hi');
    await settle();
    await chats(c).open('m-a');
    await chats(c).poll('m-a');
    expect(texts(c), ['hi', 'hi']);
    expect(chat(c).messages.last.status, MessageStatus.failed);
  });

  test('a poll while a send is in flight ends with one copy', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    final answer = Completer<http.Response>();
    late http.Response stored;
    backend.on[send] = (request) async {
      backend.on.remove(send);
      stored = await backend.handle(request);
      return answer.future;
    };
    chats(c).sendMessage('m-a', text: 'hi');
    await settle();
    await chats(c).poll('m-a');
    // The message on its way is still there next to the stored copy.
    expect(chat(c).messages.map((m) => m.status), [
      MessageStatus.sent,
      MessageStatus.sending,
    ]);
    answer.complete(stored);
    await settle();
    expect(chat(c).messages.single.status, MessageStatus.sent);
  });

  test('retrying after a lost answer asks the bot to reply', () async {
    backend.pandas.first['kind'] = 'ai';
    final c = await signedIn();
    await chats(c).open('m-a');
    loseNextAnswer();
    chats(c).sendMessage('m-a', text: 'hi');
    await settle();
    await chats(c).poll('m-a');
    final failed = chat(c).messages.last;
    expect(failed.status, MessageStatus.failed);
    expect(calls('POST /matches/m-a/reply'), 0);
    chats(c).retryMessage('m-a', failed.id);
    await settle();
    expect(calls('POST /matches/m-a/reply'), 1);
    expect(texts(c), ['hi', 'Munch :happy:']);
  });

  test('retrying a gift after a lost answer reads the wallet again', () async {
    final c = await signedIn();
    c.listen(walletProvider, (_, _) {});
    await chats(c).open('m-a');
    loseNextAnswer();
    chats(c)
        .sendMessage('m-a', gift: const Gift(kind: GiftKind.bamboo, count: 2));
    await settle();
    await chats(c).poll('m-a');
    final reads = calls('GET /me/wallet');
    chats(c).retryMessage('m-a', chat(c).messages.last.id);
    await settle();
    expect(calls('GET /me/wallet'), reads + 1);
    expect(c.read(walletProvider)!.bamboo, 28);
    expect(chat(c).messages.single.status, MessageStatus.sent);
  });

  test('a reply a newer request overtook is still shown', () async {
    backend.pandas.first['kind'] = 'ai';
    final answers = <Completer<http.Response>>[];
    backend.on['POST /matches/m-a/reply'] = (_) {
      answers.add(Completer());
      return answers.last.future;
    };
    final c = await signedIn();
    await chats(c).open('m-a');
    chats(c).sendMessage('m-a', text: 'one');
    await settle();
    chats(c).sendMessage('m-a', text: 'two');
    await settle();
    answers.first.complete(
      jsonResponse(backend.addMessage('m-a', 'to one'), 201),
    );
    await settle();
    expect(texts(c), ['one', 'two', 'to one']);
    // The newer request is still pending.
    expect(chat(c).typing, isTrue);
    answers.last.complete(
      jsonResponse(backend.addMessage('m-a', 'to two'), 201),
    );
    await settle();
    expect(texts(c), ['one', 'two', 'to one', 'to two']);
    expect(chat(c).typing, isFalse);
  });

  test('a failed read mark is retried by the next poll', () async {
    backend.addMessage('m-a', 'one');
    final c = await signedIn();
    backend.on['POST /matches/m-a/read'] = down;
    store(c).setOpenChat('m-a');
    await chats(c).open('m-a');
    await settle();
    backend.on.remove('POST /matches/m-a/read');
    await chats(c).poll('m-a');
    await settle();
    expect(backend.messages['m-a']!.single['read'], isTrue);
    final marks = calls('POST /matches/m-a/read');
    await chats(c).poll('m-a');
    await settle();
    expect(calls('POST /matches/m-a/read'), marks);
  });

  test('messages a late first load brings are marked read', () async {
    final c = await signedIn();
    final answer = Completer<http.Response>();
    backend.on['GET /matches/m-a/messages'] = (_) => answer.future;
    store(c).setOpenChat('m-a');
    final opening = chats(c).open('m-a');
    await settle();
    // Arrives after the chat was marked read.
    final late = backend.addMessage('m-a', 'late');
    answer.complete(jsonResponse([late]));
    await opening;
    await settle();
    expect(late['read'], isTrue);
  });

  test('a refused gift says why and takes nothing', () async {
    backend.wallet['lanterns'] = 1;
    final c = await signedIn();
    await chats(c).open('m-a');
    chats(c)
        .sendMessage('m-a', gift: const Gift(kind: GiftKind.lantern, count: 3));
    await settle();
    expect(chat(c).messages.single.error, 'You only have 1 lanterns.');
    expect(backend.wallet['lanterns'], 1);
    backend.wallet['lanterns'] = 3;
    chats(c).retryMessage('m-a', chat(c).messages.single.id);
    await settle();
    expect(backend.wallet['lanterns'], 0);
    expect(chat(c).messages.single.status, MessageStatus.sent);
  });

  test('uploads photos, then sends them, keeping the picked bytes', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    final bytes = Uint8List.fromList([0xff, 0xd8, 0xff]);
    chats(c).sendMessage(
      'm-a',
      photos: [ChatPhoto(url: '', width: 4, height: 3, bytes: bytes)],
    );
    await settle();
    expect(
      backend.calls.where((call) => call.startsWith('POST /matches/m-a/')),
      ['POST /matches/m-a/messages/photos', send],
    );
    final sent = chat(c).messages.single;
    expect(sent.status, MessageStatus.sent);
    expect(sent.photos.single.url, startsWith('https://photos.example/chat'));
    expect(sent.photos.single.bytes, bytes);
    expect(matches(c).match('m-a')!.lastMessage, '📷 Photo');
  });

  group('an AI panda', () {
    setUp(() => backend.pandas.first['kind'] = 'ai');

    test('types, replies and marks mine read', () async {
      final c = await signedIn();
      await chats(c).open('m-a');
      final answer = Completer<http.Response>();
      backend.on['POST /matches/m-a/reply'] = (_) => answer.future;
      chats(c).sendMessage('m-a', text: 'hi');
      await settle();
      expect(chat(c).typing, isTrue);
      backend.on.remove('POST /matches/m-a/reply');
      answer.complete(backend.handle(backend.sent('POST /matches/m-a/reply')));
      await settle();
      expect(chat(c).typing, isFalse);
      expect(texts(c), ['hi', 'Munch :happy:']);
      expect(chat(c).messages.first.read, isTrue);
      // The chat is not open, so the reply is unread.
      expect(matches(c).match('m-a')!.unreadCount, 1);
    });

    test('a failed reply can be asked for again', () async {
      backend.on['POST /matches/m-a/reply'] = down;
      final c = await signedIn();
      await chats(c).open('m-a');
      chats(c).sendMessage('m-a', text: 'hi');
      await settle();
      expect(chat(c).replyFailed, isTrue);
      expect(chat(c).typing, isFalse);
      backend.on.remove('POST /matches/m-a/reply');
      await chats(c).requestReply('m-a');
      expect(chat(c).replyFailed, isFalse);
      expect(texts(c), ['hi', 'Munch :happy:']);
    });

    test('a poll that brings the reply first adds it once', () async {
      final answer = Completer<http.Response>();
      backend.on['POST /matches/m-a/reply'] = (_) => answer.future;
      final c = await signedIn();
      await chats(c).open('m-a');
      chats(c).sendMessage('m-a', text: 'hi');
      await settle();
      final reply = backend.addMessage('m-a', 'Yo');
      await chats(c).poll('m-a');
      answer.complete(jsonResponse(reply, 201));
      await settle();
      expect(texts(c), ['hi', 'Yo']);
    });
  });

  test('a poll adds only what is new and keeps unsent messages', () async {
    backend.addMessage('m-a', 'one');
    final c = await signedIn();
    await chats(c).open('m-a');
    backend.on[send] = down;
    chats(c).sendMessage('m-a', text: 'mine');
    await settle();
    backend.addMessage('m-a', 'two');
    await chats(c).poll('m-a');
    await chats(c).poll('m-a');
    expect(texts(c), ['one', 'two', 'mine']);
    final last = backend.requests.lastWhere(
      (r) => r.method == 'GET' && r.url.path.endsWith('/messages'),
    );
    expect(last.url.queryParameters['since'], isNotNull);
    await chats(c).open('m-a');
    expect(texts(c), ['one', 'two', 'mine']);
  });

  test('a read receipt arrives with a poll', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    chats(c).sendMessage('m-a', text: 'hi');
    await settle();
    backend.messages['m-a']!.single['read'] = true;
    await chats(c).poll('m-a');
    expect(chat(c).messages.single.read, isTrue);
  });

  test('polls and syncs never overlap', () async {
    final c = await signedIn();
    await chats(c).open('m-a');
    backend.requests.clear();
    await Future.wait([chats(c).poll('m-a'), chats(c).poll('m-a')]);
    await Future.wait([store(c).sync(), store(c).sync()]);
    expect(calls('GET /matches/m-a/messages'), 1);
    expect(calls('GET /matches'), 1);
  });

  test('counts unread, except in the open chat', () async {
    final c = await signedIn();
    backend
      ..addMessage('m-a', 'one')
      ..addMessage('m-a', 'two');
    await store(c).sync();
    expect(matches(c).match('m-a')!.unreadCount, 2);
    store(c).setOpenChat('m-a');
    expect(matches(c).match('m-a')!.unreadCount, 0);
    await settle();
    expect(backend.calls, contains('POST /matches/m-a/read'));

    await chats(c).open('m-a');
    backend.addMessage('m-a', 'three');
    await chats(c).poll('m-a');
    await settle();
    expect(matches(c).match('m-a')!.unreadCount, 0);
    expect(matches(c).match('m-a')!.lastMessage, 'three');
    expect(calls('POST /matches/m-a/read'), 2);
  });

  test('a list read before a send does not undo it', () async {
    final c = await signedIn();
    final answer = Completer<http.Response>();
    backend.on['GET /matches'] = (_) => answer.future;
    final syncing = store(c).sync();
    await settle();
    chats(c).sendMessage('m-a', text: 'hi');
    answer.complete(jsonResponse([]));
    await syncing;
    expect(matches(c).match('m-a')!.lastMessage, 'hi');
  });

  test('a chat the other side ended goes away', () async {
    final c = await signedIn();
    backend.messages.remove('m-a');
    backend.matches.clear();
    await chats(c).open('m-a');
    expect(matches(c).matches, isEmpty);
    expect(matches(c).goneIds, {'a'});
  });

  test('unmatching hides the panda, and a refusal puts it back', () async {
    final c = await signedIn();
    backend.on['DELETE /matches/m-a'] = down;
    final failing = store(c).removeMatch('m-a');
    expect(matches(c).matches, isEmpty);
    expect(matches(c).goneIds, {'a'});
    await failing;
    expect(matches(c).matches.single.id, 'm-a');
    expect(matches(c).goneIds, isEmpty);
    expect(matches(c).safetyError, 'Could not unmatch. Nothing was changed.');

    backend.on.remove('DELETE /matches/m-a');
    await store(c).removeMatch('m-a');
    expect(matches(c).matches, isEmpty);
    expect(backend.matches, isEmpty);
  });

  test('a refused block or report restores the match', () async {
    backend
      ..on['POST /blocks'] = down
      ..on['POST /reports'] = down;
    final c = await signedIn();
    final blocking = store(c).blockPanda('a');
    expect(matches(c).matches, isEmpty);
    await blocking;
    expect(matches(c).matches.single.id, 'm-a');
    expect(
      matches(c).safetyError,
      'Could not block or report. Nothing was changed.',
    );
    store(c).dismissSafetyError();
    // The report page shows its own error.
    expect(await store(c).reportPanda('a', 'Other'), 'Nope.');
    expect(matches(c).safetyError, isNull);
    expect(matches(c).blockedIds, isEmpty);
    expect(matches(c).matches, hasLength(1));
  });

  test('a new match is in Matches at once and leaves the deck', () async {
    backend.mutual.add('b');
    final c = await signedIn();
    c.listen(deckProvider, (_, _) {});
    await settle();
    Deck deck() => c.read(deckProvider);
    // Already matched: not offered again.
    expect(deck().available.map((p) => p.id), ['b', 'c']);
    await c
        .read(deckProvider.notifier)
        .swipe(c.read(pandasProvider)['b']!, SwipeDirection.like);
    expect(matches(c).matches.map((m) => m.id), ['m-b', 'm-a']);
    await c.read(deckProvider.notifier).undo();
    expect(matches(c).matches.map((m) => m.id), ['m-a']);
    expect(deck().available.map((p) => p.id), ['b', 'c']);
  });

  test('a panda blocked while liked makes no match', () async {
    final answer = Completer<http.Response>();
    backend.on['POST /discover/b/like'] = (_) => answer.future;
    final c = await signedIn();
    c.listen(deckProvider, (_, _) {});
    await settle();
    final liking = c
        .read(deckProvider.notifier)
        .swipe(c.read(pandasProvider)['b']!, SwipeDirection.like);
    await settle();
    await store(c).blockPanda('b');
    answer.complete(jsonResponse({'match': backend.addMatch('b')}));
    await liking;
    await settle();
    expect(c.read(deckProvider).justMatched, isNull);
    expect(matches(c).matches.map((m) => m.pandaId), ['a']);
    expect(backend.calls, contains('DELETE /matches/m-b'));
  });

  test('late answers after a logout or a new user are dropped', () async {
    final auth = FakeAuth(stored: userId);
    final answer = Completer<http.Response>();
    final list = Completer<http.Response>();
    final c = await signedIn(auth);
    await chats(c).open('m-a');
    backend
      ..on[send] = ((_) => answer.future)
      ..on['GET /matches'] = ((_) => list.future);
    chats(c).sendMessage('m-a', text: 'hi');
    final syncing = store(c).sync();
    await settle();
    await c.read(sessionProvider.notifier).logOut();
    await settle();
    answer.complete(jsonResponse({'error': 'Nope.'}, 500));
    list.complete(jsonResponse([backend.matches.first]));
    await syncing;
    await settle();
    expect(c.read(chatsProvider), isEmpty);
    expect(matches(c).matches, isEmpty);
    expect(c.read(pandasProvider), isEmpty);
    // Nothing is asked for while signed out.
    backend.requests.clear();
    await store(c).sync();
    await chats(c).poll('m-a');
    expect(backend.requests, isEmpty);

    backend.on
      ..remove(send)
      ..remove('GET /matches')
      ..['GET /me'] = (_) async =>
          jsonResponse(meBody(profile: true, id: 'auth0|other'));
    backend.matches.clear();
    auth.loginResult = 'auth0|other';
    await c.read(sessionProvider.notifier).logIn();
    await settle();
    expect(c.read(chatsProvider), isEmpty);
    expect(matches(c).status, MatchesStatus.ready);
    expect(matches(c).matches, isEmpty);
  });

  test('reads who liked you again after a like back', () async {
    backend
      ..tier = 'plus'
      ..likers = [pandaBody('z', 'Zed')]
      ..mutual.add('z');
    final c = await signedIn();
    c.listen(likesProvider, (_, _) {});
    await settle();
    expect(c.read(likesProvider).received!.pandas.single.name, 'Zed');
    final result = await c
        .read(deckProvider.notifier)
        .likeBack(c.read(pandasProvider)['z']!);
    await settle();
    expect(result.match!.id, 'm-z');
    expect(c.read(likesProvider).received!.count, 0);
  });

  test('remembers that GIFs are off', () async {
    backend.gifsConfigured = false;
    final c = await signedIn();
    c.listen(gifsEnabledProvider, (_, _) {});
    await c.read(gifsEnabledProvider.notifier).check();
    await c.read(gifsEnabledProvider.notifier).check();
    expect(c.read(gifsEnabledProvider), isFalse);
    expect(calls('GET /gifs'), 1);
  });

  test('remembers only a definite answer about GIFs', () async {
    backend.on['GET /gifs'] = down;
    final c = await signedIn();
    c.listen(gifsEnabledProvider, (_, _) {});
    final gifs = c.read(gifsEnabledProvider.notifier);
    await gifs.check();
    expect(c.read(gifsEnabledProvider), isNull);
    backend.on.remove('GET /gifs');
    await gifs.check();
    await gifs.check();
    expect(c.read(gifsEnabledProvider), isTrue);
    expect(calls('GET /gifs'), 2);
  });
}
