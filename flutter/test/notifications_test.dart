import 'dart:async';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/logic/notifications.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/models/notification.dart';
import 'package:bamboo/models/settings.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/banners.dart';
import 'package:bamboo/state/chats.dart';
import 'package:bamboo/state/likes.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/wallet.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

const feed = 'GET /me/notifications';

AppNotification event(
  NotificationKind kind, {
  String id = 'n1',
  String? pandaId,
  String? matchId,
  String? preview,
  int? coins,
  int? count,
}) => AppNotification(
  id: id,
  kind: kind,
  pandaId: pandaId,
  matchId: matchId,
  preview: preview,
  coins: coins,
  count: count,
);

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
  c.listen(bannersProvider, (_, _) {});
  c.listen(walletProvider, (_, _) {});
  await settle();
  return c;
}

Future<void> poll(ProviderContainer c) async {
  await c.read(bannersProvider.notifier).poll();
  await settle();
}

List<String> titles(ProviderContainer c) => [
  for (final banner in c.read(bannersProvider)) banner.title,
];

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('words and links', () {
    test('match, message and earnings', () {
      final match = notificationText(
        event(NotificationKind.match),
        'Mei',
        canSeeWho: true,
      );
      expect(match.title, "It's a match! 🐼");
      expect(
        match.body,
        'Mei likes you too. Say hi before the bamboo runs out!',
      );
      final message = notificationText(
        event(NotificationKind.message, preview: 'hi'),
        'Mei',
        canSeeWho: true,
      );
      expect((message.title, message.body), ('Mei', 'hi'));
      final one = notificationText(
        event(NotificationKind.earnings, coins: 12),
        'Mei',
        canSeeWho: true,
      );
      expect(
        (one.title, one.body),
        ('+12 coins! 🪙', 'Mei unlocked your post.'),
      );
      expect(
        notificationText(
          event(NotificationKind.earnings, coins: 36, count: 3),
          null,
          canSeeWho: true,
        ).body,
        '3 pandas unlocked your posts.',
      );
    });

    test('a super-liker is named only when the plan may see them', () {
      final like = event(NotificationKind.superLike);
      expect(
        notificationText(like, 'Mei', canSeeWho: true).title,
        'Mei super-liked you ⭐',
      );
      expect(
        notificationText(like, 'Mei', canSeeWho: false).title,
        'Someone super-liked you ⭐',
      );
    });

    test('links', () {
      expect(
        notificationUrl(
          event(NotificationKind.match, matchId: 'm1'),
          canSeeWho: true,
        ),
        '/chat/m1',
      );
      expect(
        notificationUrl(event(NotificationKind.earnings), canSeeWho: true),
        '/earnings',
      );
      final like = event(NotificationKind.superLike);
      expect(notificationUrl(like, canSeeWho: true), '/likes');
      expect(
        notificationUrl(like, canSeeWho: false),
        '/paywall?perk=whoLikedYou',
      );
    });

    test('who may see who liked', () {
      final now = DateTime.utc(2026, 1, 1, 12);
      expect(canSeeWhoLiked(TierId.free, null, now), isFalse);
      expect(canSeeWhoLiked(TierId.plus, null, now), isTrue);
      expect(
        canSeeWhoLiked(TierId.free, DateTime.utc(2026, 1, 1, 13), now),
        isTrue,
      );
      expect(
        canSeeWhoLiked(TierId.free, DateTime.utc(2026, 1, 1, 11), now),
        isFalse,
      );
    });

    test('each toggle silences its own kind', () {
      final on = {for (final key in NotificationKey.values) key: true};
      for (final (kind, key) in [
        (NotificationKind.match, NotificationKey.newMatches),
        (NotificationKind.message, NotificationKey.messages),
        (NotificationKind.superLike, NotificationKey.superLikes),
        (NotificationKind.earnings, NotificationKey.earnings),
      ]) {
        expect(shouldNotify(event(kind), on), isTrue);
        expect(shouldNotify(event(kind), null), isTrue);
        expect(shouldNotify(event(kind), {...on, key: false}), isFalse);
      }
    });

    test('never for the open chat or a blocked panda', () {
      final message = event(NotificationKind.message, matchId: 'm1');
      expect(shouldNotify(message, null, openChatId: 'm1'), isFalse);
      expect(shouldNotify(message, null, openChatId: 'm2'), isTrue);
      expect(
        shouldNotify(
          event(NotificationKind.match, pandaId: 'p1'),
          null,
          blockedIds: {'p1'},
        ),
        isFalse,
      );
    });

    test('earnings that arrive together become one', () {
      final grouped = groupEarnings([
        event(NotificationKind.earnings, id: 'a', coins: 12, pandaId: 'p1'),
        event(NotificationKind.match, id: 'b'),
        event(NotificationKind.earnings, id: 'c', coins: 24, count: 2),
      ]);
      expect([for (final e in grouped) e.id], ['b', 'c']);
      expect((grouped[1].coins, grouped[1].count), (36, 3));
      expect(grouped[1].pandaId, isNull);
      final one = [event(NotificationKind.earnings, coins: 12)];
      expect(groupEarnings(one), same(one));
    });
  });

  test('the feed is read after the cursor, and bad shapes are a 502', () async {
    final asked = <String>[];
    var body = <Object?>[];
    final api = fakeApi((request) async {
      asked.add(request.url.query);
      return jsonResponse(body);
    });
    expect(await api.getNotifications('t'), isEmpty);
    await api.getNotifications('t', after: '7');
    expect(asked, ['', 'after=7']);
    body = [
      {'id': '1', 'kind': 'nudge', 'createdAt': '2026-01-01T00:00:00Z'},
    ];
    await expectLater(
      api.getNotifications('t'),
      apiError('The backend returned invalid notifications.', 502),
    );
  });

  group('the store', () {
    setUp(() => backend = FakeBackend());

    test('the first read only sets the cursor', () async {
      backend.addEvent('superLike');
      final c = await signedIn();
      await poll(c);
      expect(titles(c), isEmpty);
      final next = backend.addEvent('superLike', pandaId: 'a');
      await poll(c);
      expect(titles(c), ['Someone super-liked you ⭐']);
      await poll(c);
      expect(backend.sent(feed).url.queryParameters['after'], next['id']);
      expect(titles(c), hasLength(1));
    });

    test('Free never gets a name or avatar of a super-liker', () async {
      final c = await signedIn();
      backend.addMatch('b');
      await poll(c);
      backend.addEvent('superLike', pandaId: 'b');
      await poll(c);
      final banner = c.read(bannersProvider).single;
      expect(banner.panda, isNull);
      expect('${banner.title}${banner.body}', isNot(contains('Ben')));
      expect(banner.url, '/paywall?perk=whoLikedYou');
    });

    test('a flute shows who it was', () async {
      backend.likesUnlockedUntil = '2099-01-01T00:00:00Z';
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      backend.addEvent('superLike', pandaId: 'b');
      await poll(c);
      expect(titles(c), ['Ben super-liked you ⭐']);
    });

    test('a match loads the matches first, so it is named', () async {
      final c = await signedIn();
      await poll(c);
      backend.addMatch('b');
      backend.addEvent('match', pandaId: 'b', matchId: 'm-b');
      await poll(c);
      expect(c.read(matchesProvider).match('m-b'), isNotNull);
      expect(c.read(bannersProvider).single.body, startsWith('Ben likes you'));
    });

    test('a new message from the other side', () async {
      backend
        ..addMatch('b')
        ..addMessage('m-b', 'old');
      final c = await signedIn();
      await poll(c);
      expect(titles(c), isEmpty);
      backend.addMessage('m-b', 'hello :happy:');
      await poll(c);
      final banner = c.read(bannersProvider).single;
      expect((banner.title, banner.url), ('Ben', '/chat/m-b'));
      expect(banner.body, isNot(contains(':happy:')));
      // Nothing new, nothing again.
      await poll(c);
      expect(titles(c), hasLength(1));
    });

    test('not for my own send, the open chat or a new match', () async {
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      // Mine, sent from another device.
      backend.addMessage('m-b', 'me again', sender: userId);
      backend
        ..addMatch('c')
        ..addMessage('m-c', 'hi');
      await poll(c);
      expect(titles(c), isEmpty);
      c.read(matchesProvider.notifier).setOpenChat('m-b');
      backend.addMessage('m-b', 'read on screen');
      await poll(c);
      expect(titles(c), isEmpty);
    });

    test('a super-like reads who liked you again', () async {
      final c = await signedIn();
      await poll(c);
      c.listen(likesProvider, (_, _) {});
      await settle();
      expect(c.read(likesProvider).received!.count, 0);
      backend.likers.add({...backend.pandas.first, 'id': 'z'});
      backend.addEvent('superLike', pandaId: 'z');
      await poll(c);
      expect(c.read(likesProvider).received!.count, 1);
    });

    test('a message seen in the open chat raises nothing later', () async {
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      const read = 'POST /matches/m-b/read';
      backend.on[read] = (_) async => jsonResponse({'error': 'No.'}, 500);
      final matches = c.read(matchesProvider.notifier);
      matches.setOpenChat('m-b');
      backend.addMessage('m-b', 'seen on screen');
      await c.read(chatsProvider.notifier).open('m-b');
      await settle();
      matches.clearOpenChat('m-b');
      await poll(c);
      expect(titles(c), isEmpty);
      backend.addMessage('m-b', 'a new one');
      await poll(c);
      expect(titles(c), ['Ben']);
    });

    test('a list read while the chat is open counts as seen', () async {
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      final matches = c.read(matchesProvider.notifier);
      matches.setOpenChat('m-b');
      await settle();
      backend.addMessage('m-b', 'seen on screen');
      await poll(c);
      matches.clearOpenChat('m-b');
      // The server still has it unread.
      await poll(c);
      expect(titles(c), isEmpty);
    });

    test('a new message after one read elsewhere', () async {
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      backend.addMessage('m-b', 'first');
      await poll(c);
      c
          .read(bannersProvider.notifier)
          .dismiss(c.read(bannersProvider).single.id);
      backend.messages['m-b']!.single['read'] = true;
      backend.addMessage('m-b', 'second');
      await poll(c);
      expect(c.read(bannersProvider).single.body, 'second');
    });

    test('matches recover through the poll after a failed load', () async {
      backend.on['GET /matches'] = (_) async =>
          jsonResponse({'error': 'No.'}, 500);
      final c = await signedIn();
      expect(c.read(matchesProvider).status, MatchesStatus.error);
      await poll(c);
      backend.on.clear();
      await poll(c);
      expect(c.read(matchesProvider).status, MatchesStatus.ready);
      backend.addMatch('b');
      backend.addEvent('match', pandaId: 'b', matchId: 'm-b');
      await poll(c);
      expect(titles(c), hasLength(1));
    });

    test('a poll asked for while one is in flight still runs', () async {
      final c = await signedIn();
      await poll(c);
      final answer = Completer<http.Response>();
      backend.on[feed] = (_) => answer.future;
      final first = c.read(bannersProvider.notifier).poll();
      await settle();
      backend.on.clear();
      backend.addEvent('superLike');
      // The app comes back while the old request still hangs.
      await c.read(bannersProvider.notifier).poll(again: true);
      answer.complete(jsonResponse([]));
      await first;
      await settle();
      expect(titles(c), hasLength(1));
    });

    test('blocking a panda drops its waiting banner', () async {
      backend.addMatch('b');
      final c = await signedIn();
      await poll(c);
      backend.addMessage('m-b', 'hello');
      await poll(c);
      expect(titles(c), ['Ben']);
      await c.read(matchesProvider.notifier).blockPanda('b');
      expect(titles(c), isEmpty);
    });

    test('a toggle that is off silences its kind', () async {
      backend.notifications['superLikes'] = false;
      final c = await signedIn();
      await poll(c);
      backend.addEvent('superLike');
      await poll(c);
      expect(titles(c), isEmpty);
    });

    test('at most five wait, and earnings come as one', () async {
      final c = await signedIn();
      await poll(c);
      for (var i = 0; i < 7; i++) {
        backend.addEvent('superLike');
      }
      backend
        ..addEvent('earnings', coins: 3)
        ..addEvent('earnings', coins: 4);
      final wallets = backend.calls.where((k) => k == 'GET /me/wallet').length;
      await poll(c);
      expect(titles(c), hasLength(5));
      expect(titles(c).last, '+7 coins! 🪙');
      expect(
        backend.calls.where((k) => k == 'GET /me/wallet').length,
        wallets + 1,
      );
    });

    test('a late answer for the user who left is dropped', () async {
      final c = await signedIn();
      await poll(c);
      final answer = Completer<http.Response>();
      backend.on[feed] = (_) => answer.future;
      final late = c.read(bannersProvider.notifier).poll();
      await settle();
      backend.on.clear();
      await c.read(sessionProvider.notifier).logOut();
      await c.read(sessionProvider.notifier).logIn();
      await settle();
      answer.complete(
        jsonResponse([
          {'id': '9', 'kind': 'superLike', 'createdAt': '2026-01-01T00:00:00Z'},
        ]),
      );
      await late;
      await poll(c);
      // The old user's event set no cursor for the new one.
      expect(backend.sent(feed).url.queryParameters['after'], isNull);
      expect(titles(c), isEmpty);
    });

    test('the next user starts with a fresh cursor', () async {
      final auth = FakeAuth(stored: userId);
      final c = ProviderContainer(
        overrides: [
          authClientProvider.overrideWithValue(auth),
          apiClientProvider.overrideWithValue(fakeApi(backend.handle)),
        ],
      );
      addTearDown(c.dispose);
      c.listen(sessionProvider, (_, _) {});
      await settle();
      c.listen(bannersProvider, (_, _) {});
      backend.addEvent('superLike');
      await poll(c);
      await c.read(sessionProvider.notifier).logOut();
      await c.read(sessionProvider.notifier).logIn();
      await settle();
      backend.addEvent('superLike');
      await poll(c);
      expect(backend.sent(feed).url.queryParameters['after'], isNull);
      expect(titles(c), isEmpty);
    });
  });
}
