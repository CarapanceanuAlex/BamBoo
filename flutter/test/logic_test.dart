import 'package:bamboo/logic/deck_ads.dart';
import 'package:bamboo/logic/distance.dart';
import 'package:bamboo/logic/emojis.dart';
import 'package:bamboo/logic/filters.dart';
import 'package:bamboo/logic/interests.dart';
import 'package:bamboo/logic/profile.dart';
import 'package:bamboo/logic/swipe.dart';
import 'package:bamboo/logic/text.dart';
import 'package:bamboo/logic/tiers.dart';
import 'package:bamboo/logic/time.dart';
import 'package:bamboo/models/panda.dart';
import 'package:bamboo/models/preferences.dart';
import 'package:bamboo/theme/icons.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support.dart';

void main() {
  group('interests', () {
    test('have unique ids, an icon each and only listed categories', () {
      final ids = {for (final i in interests) i.id};
      expect(ids.length, interests.length);
      expect(interestIcons.keys.toSet(), ids);
      expect({for (final i in interests) i.category}, {...interestCategories});
    });

    test('puts shared ones first and skips unknown ids', () {
      expect(sharedFirst(['d', 'c', 'b', 'a'], ['a', 'c']), [
        'c',
        'a',
        'd',
        'b',
      ]);
      expect(interestLabels(['tea', 'nope', 'hiking']), ['Tea', 'Hiking']);
    });
  });

  group('filters', () {
    final panda = Panda.fromJson(
      pandaBody('a', 'Ann', distanceKm: 10, interests: ['tea', 'hiking']),
    );

    test('are active once anything changes', () {
      expect(filtersActive(defaultFilters), isFalse);
      for (final changed in [
        defaultFilters.copyWith(minAge: 19),
        defaultFilters.copyWith(maxAge: 98),
        defaultFilters.copyWith(maxDistanceKm: () => 20),
        defaultFilters.copyWith(interests: ['tea']),
      ]) {
        expect(filtersActive(changed), isTrue);
      }
    });

    test('include the edges and any shared interest', () {
      bool ok(DiscoveryPreferences f) => matchesFilters(panda, f);
      expect(ok(defaultFilters.copyWith(minAge: 25, maxAge: 25)), isTrue);
      expect(ok(defaultFilters.copyWith(minAge: 26)), isFalse);
      expect(ok(defaultFilters.copyWith(maxAge: 24)), isFalse);
      expect(ok(defaultFilters.copyWith(maxDistanceKm: () => 10)), isTrue);
      expect(ok(defaultFilters.copyWith(maxDistanceKm: () => 9)), isFalse);
      expect(ok(defaultFilters.copyWith(interests: ['gym', 'tea'])), isTrue);
      expect(ok(defaultFilters.copyWith(interests: ['gym'])), isFalse);
    });

    test('never drop a hidden distance', () {
      final hidden = Panda.fromJson(pandaBody('a', 'Ann', distanceKm: null));
      expect(
        matchesFilters(hidden, defaultFilters.copyWith(maxDistanceKm: () => 5)),
        isTrue,
      );
    });
  });

  group('deck ads', () {
    List<Panda> pandas(int n) => [
      for (var i = 0; i < n; i++) Panda.fromJson(pandaBody('p$i', 'P$i')),
    ];
    String kinds(List<DeckItem> items) =>
        items.map((i) => i is AdItem ? 'a' : 'p').join();

    test('come after every five pandas, never last', () {
      expect(kinds(deckWithAds(pandas(12), enabled: true)), 'pppppapppppapp');
      expect(kinds(deckWithAds(pandas(5), enabled: true)), 'ppppp');
      expect(kinds(deckWithAds(pandas(12), enabled: false)), 'p' * 12);
    });

    test('alternate plan and shop ads', () {
      final ads = deckWithAds(pandas(30), enabled: true).whereType<AdItem>();
      expect(ads.map((a) => a.planTier), [
        TierId.premium,
        null,
        TierId.plus,
        null,
        TierId.premium,
      ]);
    });

    test('keep slots and keys after swipes', () {
      final all = pandas(14);
      final full = deckWithAds(all, enabled: true).map((i) => i.key).toList();
      final after = deckWithAds(all.sublist(3), enabled: true, consumed: 3);
      expect(after.map((i) => i.key), full.sublist(3));
      final past = deckWithAds(all.sublist(5), enabled: true, consumed: 6);
      expect(past.map((i) => i.key), full.sublist(6));
    });
  });

  group('tiers', () {
    final noon = DateTime(2026, 12, 5, 12);
    Usage usage({int likes = 0, int superLikes = 0}) => Usage(
      likes: likes,
      superLikes: superLikes,
      undos: 0,
      resetsAt: nextMidnight(noon),
    );

    test('match the plan table and never go below zero', () {
      expect(dailyLimit(TierId.free, Perk.likes), 50);
      expect(dailyLimit(TierId.plus, Perk.superLikes), 5);
      expect(dailyLimit(TierId.premium, Perk.superLikes), isNull);
      final used = usage(likes: 49, superLikes: 3);
      expect(remaining(TierId.free, used, Perk.likes), 1);
      expect(remaining(TierId.free, used, Perk.superLikes), 0);
      expect(remaining(TierId.plus, used, Perk.superLikes), 2);
      expect(remaining(TierId.plus, used, Perk.likes), isNull);
    });

    test('give a tier the perks at or below its level', () {
      expect(tierHasPerk(TierId.free, Perk.noAds), isFalse);
      expect(tierHasPerk(TierId.plus, Perk.noAds), isTrue);
      expect(tierHasPerk(TierId.plus, Perk.impostorRadar), isFalse);
      expect(tierHasPerk(TierId.premium, Perk.impostorRadar), isTrue);
      expect(SwipeDirection.pass.limit, isNull);
      expect(SwipeDirection.superlike.limit, Perk.superLikes);
    });

    test('start the counters over at local midnight', () {
      final used = usage(likes: 7);
      expect(currentUsage(used, DateTime(2026, 12, 5, 23, 59)).likes, 7);
      final next = currentUsage(used, DateTime(2026, 12, 6, 0, 0, 1));
      expect(next.likes, 0);
      expect(next.resetsAt, DateTime(2026, 12, 7));
    });

    test('format prices', () {
      expect(formatPrice(TierId.free), 'Free');
      expect(formatPrice(TierId.premium), '€14.99/month');
    });
  });

  test('steps the filters within their bounds', () {
    const edge = defaultFilters;
    expect(stepMinAge(edge, -1).minAge, 18);
    expect(stepMaxAge(edge, 1).maxAge, 99);
    final narrow = edge.copyWith(minAge: 30, maxAge: 30);
    expect(stepMinAge(narrow, 1).minAge, 30);
    expect(stepMaxAge(narrow, -1).maxAge, 30);

    int? km(int? from, {required bool up}) => stepDistance(
      edge.copyWith(maxDistanceKm: () => from),
      up: up,
    ).maxDistanceKm;
    expect(km(null, up: false), 50);
    expect(km(null, up: true), isNull);
    expect(km(50, up: true), isNull);
    expect(km(45, up: true), 50);
    expect(km(10, up: false), 5);
    expect(km(5, up: false), 5);
  });

  test('formats distances in whole kilometres', () {
    expect(distanceAway(0), 'Less than 1 km away');
    expect(distanceAway(0.99), 'Less than 1 km away');
    expect(distanceAway(1), '1 km away');
    expect(distanceAway(12.6), '13 km away');
  });

  test('cuts text by code points without splitting a character', () {
    const family = '👨‍👩‍👧';
    expect(family.runes.length, 5);
    expect(limitRunes('abc', 3), 'abc');
    expect(limitRunes('ab$family', 7), 'ab$family');
    expect(limitRunes('ab$family', 6), 'ab');
    expect(initial('$family Bao'), family);
    expect(initial(''), '');
  });

  test('time ago', () {
    final now = DateTime.utc(2026, 12, 5, 12);
    String ago(Duration d) => timeAgo(now.subtract(d), now);
    expect(ago(const Duration(seconds: 59)), 'now');
    expect(ago(const Duration(minutes: 5)), '5m');
    expect(ago(const Duration(hours: 2)), '2h');
    expect(ago(const Duration(days: 3)), '3d');
  });

  test('emoji tokens', () {
    expect(splitEmojiTokens('hi :happy: there'), [
      (emoji: false, value: 'hi '),
      (emoji: true, value: 'happy'),
      (emoji: false, value: ' there'),
    ]);
    expect(splitEmojiTokens('a :nope: b'), [
      (emoji: false, value: 'a :nope: b'),
    ]);
    expect(splitEmojiTokens(':p:inlove:'), [
      (emoji: false, value: ':p'),
      (emoji: true, value: 'inlove'),
    ]);
    expect(splitEmojiTokens(''), isEmpty);
  });

  test('profile rules and copy', () {
    String? problem(
      ProfileField field, {
      String name = '',
      String age = '',
      int count = 0,
    }) => profileProblem(
      field,
      name: name,
      age: age,
      photos: count,
      bio: ' ',
      interests: count,
      location: '',
    );
    expect(problem(ProfileField.name, name: '  '), 'Enter a name.');
    for (final age in ['', '17', '100', '2.5', 'x']) {
      expect(
        problem(ProfileField.age, age: age),
        'Enter an age from 18 to 99.',
      );
    }
    expect(problem(ProfileField.age, age: '18'), isNull);
    expect(problem(ProfileField.age, age: '99'), isNull);
    expect(problem(ProfileField.photos), 'Add at least one photo.');
    expect(problem(ProfileField.bio), 'Write a short bio.');
    expect(
      problem(ProfileField.interests, count: 2),
      'Pick at least 3 interests.',
    );
    expect(problem(ProfileField.location), 'Enter a location.');
  });

  group('swipe', () {
    const span = 400.0;
    SwipeDirection? decide(Offset drag, [Offset velocity = Offset.zero]) =>
        swipeDecision(drag, velocity, span);

    test('commits past 30% of the width or on a flick', () {
      expect(decide(const Offset(121, 0)), SwipeDirection.like);
      expect(decide(const Offset(-121, 0)), SwipeDirection.pass);
      expect(decide(const Offset(119, 0)), isNull);
      expect(
        decide(const Offset(20, 0), const Offset(900, 0)),
        SwipeDirection.like,
      );
      expect(decide(const Offset(0, -121)), SwipeDirection.superlike);
      expect(
        decide(const Offset(0, -20), const Offset(0, -900)),
        SwipeDirection.superlike,
      );
      expect(decide(const Offset(0, 300)), isNull);
    });

    test('lets the dominant axis decide a diagonal', () {
      expect(decide(const Offset(130, -140)), SwipeDirection.superlike);
      expect(decide(const Offset(140, -130)), SwipeDirection.like);
      expect(
        swipeProgress(SwipeDirection.like, const Offset(100, -100), span),
        0,
      );
    });

    test('lifts and fades the pack', () {
      expect(packLift(const Offset(60, 0), span), 0.5);
      expect(packLift(const Offset(500, 0), span), 1);
      expect([0.0, 1.0, 2.0, 3.0].map(packOpacity), [1, 1, 0.85, 0]);
    });
  });
}
