import 'dart:async';
import 'dart:io';

import 'package:bamboo/api/api_client.dart';
import 'package:bamboo/api/api_error.dart';
import 'package:bamboo/logic/filters.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/models/panda.dart';
import 'package:bamboo/models/user.dart';
import 'package:bamboo/state/auth_client.dart';
import 'package:bamboo/state/discover.dart';
import 'package:bamboo/state/matches.dart';
import 'package:bamboo/state/pandas.dart';
import 'package:bamboo/state/preferences.dart';
import 'package:bamboo/state/session.dart';
import 'package:bamboo/state/subscription.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'support.dart';

late FakeBackend backend;

Future<void> settle() => Future<void>.delayed(const Duration(milliseconds: 5));

// A signed-in app state with the deck, filters and plan loaded.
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
  c.listen(deckProvider, (_, _) {});
  c.listen(discoveryProvider, (_, _) {});
  c.listen(planProvider, (_, _) {});
  await settle();
  return c;
}

Panda panda(ProviderContainer c, String id) => c.read(pandasProvider)[id]!;

Future<http.Response> down(http.Request _) async =>
    jsonResponse({'error': 'Nope.'}, 500);

void main() {
  setUp(() => backend = FakeBackend());

  Deck deck(ProviderContainer c) => c.read(deckProvider);
  DeckNotifier swipes(ProviderContainer c) => c.read(deckProvider.notifier);
  List<String> names(ProviderContainer c) => [
    for (final panda in deck(c).visible(defaultFilters)) panda.id,
  ];

  test('a liked panda stays away even without a match', () async {
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.like);
    expect(names(c), ['b', 'c']);
    expect(deck(c).canUndo, isFalse);
    expect(deck(c).consumed, 1);
  });

  test('a mutual like is announced and can be undone', () async {
    backend.on['POST /discover/a/like'] = (_) async =>
        jsonResponse(matchBody('a', superLike: true));
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.superlike);
    expect(deck(c).justMatched!.match.superLike, isTrue);
    expect(deck(c).canUndo, isTrue);
    await swipes(c).undo();
    expect(backend.calls, contains('POST /discover/a/undo'));
    expect(names(c), ['a', 'b', 'c']);
    expect(deck(c).consumed, 0);
    expect(deck(c).canUndo, isFalse);
  });

  test('a failed like puts the card and its slot back', () async {
    backend.on['POST /discover/a/like'] = down;
    final c = await signedIn();
    final perk = await swipes(c).swipe(panda(c, 'a'), SwipeDirection.like);
    expect(perk, isNull);
    expect(names(c), ['a', 'b', 'c']);
    expect(deck(c).consumed, 0);
    expect(deck(c).error, 'Nope.');
  });

  test('the ad slots never go below zero', () async {
    final undone = Completer<http.Response>();
    final liked = Completer<http.Response>();
    backend
      ..on['POST /discover/a/undo'] = ((_) => undone.future)
      ..on['POST /discover/b/like'] = ((_) => liked.future);
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.pass);
    final undoing = swipes(c).undo();
    final liking = swipes(c).swipe(panda(c, 'b'), SwipeDirection.like);
    undone.complete(http.Response('', 204));
    await undoing;
    liked.complete(jsonResponse({'error': 'Nope.'}, 500));
    await liking;
    expect(deck(c).consumed, 0);
  });

  test('a refused like asks for the paywall', () async {
    backend.on['POST /discover/a/like'] = (_) async => jsonResponse({
      'error': 'No likes left today.',
      'code': 'limit_reached',
      'perk': 'likes',
    }, 429);
    final c = await signedIn();
    expect(
      await swipes(c).swipe(panda(c, 'a'), SwipeDirection.like),
      Perk.likes,
    );
    expect(deck(c).error, isEmpty);
    expect(names(c), ['a', 'b', 'c']);
  });

  test('a failed pass brings the panda back', () async {
    backend.on['POST /discover/a/pass'] = down;
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.pass);
    expect(names(c), ['a', 'b', 'c']);
    expect(deck(c).error, 'Nope.');
    expect(deck(c).canUndo, isFalse);
  });

  test('a failed undo changes nothing, and it is sent only once', () async {
    final answer = Completer<http.Response>();
    backend.on['POST /discover/a/undo'] = (_) => answer.future;
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.pass);
    final first = swipes(c).undo();
    final second = swipes(c).undo();
    answer.complete(jsonResponse({'error': 'Too late.'}, 409));
    await first;
    await second;
    expect(backend.calls.where((call) => call.endsWith('/undo')), hasLength(1));
    expect(names(c), ['b', 'c']);
    expect(deck(c).error, 'Too late.');
    expect(deck(c).canUndo, isTrue);
  });

  test('no undo left asks for the paywall without calling', () async {
    backend.undos = 1;
    final c = await signedIn();
    await swipes(c).swipe(panda(c, 'a'), SwipeDirection.pass);
    expect(await swipes(c).undo(), Perk.undos);
    expect(backend.calls, isNot(contains('POST /discover/a/undo')));
  });

  test('limits count usage and bought extras', () async {
    backend
      ..likes = 50
      ..superLikes = 1
      ..undos = 1
      ..wallet['extraUndos'] = 2;
    final c = await signedIn();
    final plan = c.read(planProvider);
    expect(plan.left(Perk.likes), 0);
    expect(plan.left(Perk.undos), 2);
    expect(plan.blockedPerk(SwipeDirection.like), Perk.likes);
    expect(plan.blockedPerk(SwipeDirection.superlike), Perk.superLikes);
    expect(plan.blockedPerk(SwipeDirection.pass), isNull);
    expect(const Plan().blockedPerk(SwipeDirection.like), isNull);
  });

  test('a failed block shows the panda again', () async {
    backend.on['POST /blocks'] = down;
    final c = await signedIn();
    final blocking = c.read(matchesProvider.notifier).blockPanda('a');
    expect(names(c), ['b', 'c']);
    await blocking;
    expect(names(c), ['a', 'b', 'c']);
    expect(
      c.read(matchesProvider).safetyError,
      'Could not block or report. Nothing was changed.',
    );
  });

  test('a failed filter save rolls back', () async {
    backend.on['PUT /me/preferences'] = down;
    final c = await signedIn();
    final saving = swipes(c).saveFilters(defaultFilters.copyWith(minAge: 30));
    expect(c.read(discoveryProvider).value!.minAge, 30);
    await saving;
    expect(c.read(discoveryProvider).value!.minAge, 18);
    expect(deck(c).error, 'Nope.');
  });

  test('logout resets everything and drops late results', () async {
    final answer = Completer<http.Response>();
    backend.on['POST /discover/a/like'] = (_) => answer.future;
    final c = await signedIn();
    final liking = swipes(c).swipe(panda(c, 'a'), SwipeDirection.like);
    await settle();
    await c.read(sessionProvider.notifier).logOut();
    await settle();
    expect(deck(c).profiles, isNull);
    expect(c.read(discoveryProvider).value, isNull);
    expect(c.read(planProvider).subscription, isNull);
    answer.complete(jsonResponse(matchBody('a')));
    await liking;
    expect(deck(c).justMatched, isNull);
    expect(deck(c).likedIds, isEmpty);
  });

  group('saveProfile', () {
    late Directory dir;
    setUp(() => dir = Directory.systemTemp.createTempSync('bamboo'));
    tearDown(() => dir.deleteSync(recursive: true));

    Photo draft(String name, [List<int> bytes = const [0xff, 0xd8, 0xff]]) {
      final file = File('${dir.path}/$name')..writeAsBytesSync(bytes);
      return Photo(id: name, url: file.path, thumbUrl: file.path, alt: 'x');
    }

    UserProfile profile(List<Photo> photos) => UserProfile(
      name: 'Bao',
      age: 24,
      bio: 'Hi',
      photos: photos,
      interests: const ['tea', 'naps', 'gym'],
      location: 'Chengdu',
    );

    const kept = Photo(id: 'p1', url: 'u', thumbUrl: 'u', alt: 'a');

    test('uploads new photos, then saves them in order', () async {
      final c = await signedIn();
      backend.requests.clear();
      await c
          .read(sessionProvider.notifier)
          .saveProfile(profile([draft('one'), kept, draft('two')]));
      expect(backend.calls.where((call) => call.contains('/me/p')), [
        'POST /me/photos',
        'POST /me/photos',
        'PUT /me/profile',
      ]);
      final body = backend.sent('PUT /me/profile').body;
      expect(RegExp('"id":"(\\w+)"').allMatches(body).map((m) => m[1]), [
        'up1',
        'p1',
        'up2',
      ]);
      expect(c.read(sessionProvider).ready, isTrue);
    });

    test('removes uploads when a later one fails', () async {
      final c = await signedIn();
      await expectLater(
        c
            .read(sessionProvider.notifier)
            .saveProfile(
              profile([
                draft('one'),
                draft('two', [1, 2, 3]),
              ]),
            ),
        throwsA(isA<ApiError>()),
      );
      expect(backend.calls, contains('DELETE /me/photos/up1'));
      expect(backend.calls, isNot(contains('PUT /me/profile')));
    });

    for (final (status, cleans) in [(400, true), (502, true), (500, false)]) {
      test('after a $status on save: cleanup $cleans', () async {
        backend.on['PUT /me/profile'] = (_) async =>
            jsonResponse({'error': 'No.'}, status);
        final c = await signedIn();
        await expectLater(
          c.read(sessionProvider.notifier).saveProfile(profile([draft('one')])),
          throwsA(isA<ApiError>()),
        );
        expect(backend.calls.contains('DELETE /me/photos/up1'), cleans);
      });
    }

    test('does not sign back in after logout', () async {
      final answer = Completer<http.Response>();
      backend.on['PUT /me/profile'] = (_) => answer.future;
      final c = await signedIn();
      final saving = c
          .read(sessionProvider.notifier)
          .saveProfile(profile([kept]));
      await settle();
      await c.read(sessionProvider.notifier).logOut();
      answer.complete(jsonResponse(meBody(profile: true)));
      await saving;
      expect(c.read(sessionProvider).status, SessionStatus.signedOut);
    });
  });
}
