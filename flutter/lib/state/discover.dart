import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../logic/filters.dart';
import '../logic/tiers.dart';
import '../models/match.dart';
import '../models/panda.dart';
import '../models/preferences.dart';
import 'matches.dart';
import 'pandas.dart';
import 'preferences.dart';
import 'subscription.dart';
import 'user_scope.dart';

// One step back only: the last swipe, and the match it made if any.
typedef LastSwipe = ({String pandaId, String? matchId, int? slot});

typedef NewMatch = ({Match match, Panda panda});

@immutable
class Deck {
  const Deck({
    this.profiles,
    this.loadFailed = false,
    this.likingIds = const {},
    this.likedIds = const {},
    this.passedIds = const {},
    this.goneIds = const {},
    this.matchedIds = const {},
    this.consumed = 0,
    this.returnedId,
    this.lastSwipe,
    this.undoBusy = false,
    this.justMatched,
    this.error = '',
  });

  // Null until loaded.
  final List<Panda>? profiles;
  final bool loadFailed;
  // Likes still with the server: hidden, so the card does not flash back.
  final Set<String> likingIds;
  final Set<String> likedIds;
  final Set<String> passedIds;
  // Blocked or unmatched, and matched: hidden from the deck.
  final Set<String> goneIds;
  final Set<String> matchedIds;
  // Cards swiped off this deck, ads included: keeps the ads in their slots.
  final int consumed;
  // The undone panda goes back on top.
  final String? returnedId;
  final LastSwipe? lastSwipe;
  final bool undoBusy;
  final NewMatch? justMatched;
  final String error;

  List<Panda> get available => [
    for (final panda in profiles ?? const <Panda>[])
      if (!likedIds.contains(panda.id) &&
          !likingIds.contains(panda.id) &&
          !passedIds.contains(panda.id) &&
          !goneIds.contains(panda.id) &&
          !matchedIds.contains(panda.id))
        panda,
  ];

  List<Panda> visible(DiscoveryPreferences filters) => [
    for (final panda in available)
      if (panda.id == returnedId) panda,
    for (final panda in available)
      if (panda.id != returnedId && matchesFilters(panda, filters)) panda,
  ];

  // A swipe is undoable only while it still stands: Start over, unmatching and blocking void it.
  bool get canUndo {
    final last = lastSwipe;
    return !undoBusy &&
        last != null &&
        !goneIds.contains(last.pandaId) &&
        (last.matchId != null || passedIds.contains(last.pandaId));
  }

  // The functions are for the fields where null is a value.
  Deck copyWith({
    List<Panda>? profiles,
    bool? loadFailed,
    Set<String>? likingIds,
    Set<String>? likedIds,
    Set<String>? passedIds,
    Set<String>? goneIds,
    Set<String>? matchedIds,
    int? consumed,
    String? Function()? returnedId,
    LastSwipe? Function()? lastSwipe,
    bool? undoBusy,
    NewMatch? Function()? justMatched,
    String? error,
  }) => Deck(
    profiles: profiles ?? this.profiles,
    loadFailed: loadFailed ?? this.loadFailed,
    likingIds: likingIds ?? this.likingIds,
    likedIds: likedIds ?? this.likedIds,
    passedIds: passedIds ?? this.passedIds,
    goneIds: goneIds ?? this.goneIds,
    matchedIds: matchedIds ?? this.matchedIds,
    consumed: consumed ?? this.consumed,
    returnedId: returnedId == null ? this.returnedId : returnedId(),
    lastSwipe: lastSwipe == null ? this.lastSwipe : lastSwipe(),
    undoBusy: undoBusy ?? this.undoBusy,
    justMatched: justMatched == null ? this.justMatched : justMatched(),
    error: error ?? this.error,
  );
}

// The deck of one user: swipes and undo.
class DeckNotifier extends Notifier<Deck> with UserScoped<Deck> {
  int _read = 0;

  @override
  Deck build() {
    if (watchUser() == null) return const Deck();
    ref.listen(matchesProvider, (previous, next) {
      // The server left a blocked panda out, so an unblocked one has to be fetched again.
      final freed = next.unblockedIds.difference(
        previous?.unblockedIds ?? const {},
      );
      if (freed.isNotEmpty) {
        state = state.copyWith(
          likedIds: state.likedIds.difference(freed),
          passedIds: state.passedIds.difference(freed),
        );
        _load();
      }
      final matched = _matchedIds(next);
      if (!setEquals(next.goneIds, state.goneIds) ||
          !setEquals(matched, state.matchedIds)) {
        state = state.copyWith(goneIds: next.goneIds, matchedIds: matched);
      }
    });
    final matches = ref.read(matchesProvider);
    _load();
    return Deck(goneIds: matches.goneIds, matchedIds: _matchedIds(matches));
  }

  Set<String> _matchedIds(Matches matches) => {
    for (final match in matches.matches) match.pandaId,
  };

  ApiClient get _api => ref.read(apiClientProvider);

  Future<void> _load() async {
    final current = guard();
    final read = ++_read;
    try {
      final profiles = await _api.discover(await token());
      if (!current() || read != _read) return;
      ref.read(pandasProvider.notifier).remember(profiles);
      state = state.copyWith(profiles: profiles, loadFailed: false);
    } catch (error) {
      debugPrint('Could not load profiles: $error');
      // A deck already shown stays.
      if (current() && read == _read && state.profiles == null) {
        state = state.copyWith(loadFailed: true);
      }
    }
  }

  void retry() {
    state = state.copyWith(loadFailed: false);
    _load();
  }

  // An ad only takes up its slot.
  void dismissAd() => state = state.copyWith(consumed: state.consumed + 1);

  // A card left the deck. Returns the perk to show on the paywall when the server refuses.
  // `top` is false for a choice that did not come off the top card.
  Future<Perk?> swipe(
    Panda panda,
    SwipeDirection direction, {
    bool top = true,
  }) async {
    final current = guard();
    final id = panda.id;
    final slot = top ? state.consumed : null;
    state = state.copyWith(
      consumed: state.consumed + (top ? 1 : 0),
      returnedId: () => null,
      error: '',
    );
    if (direction == SwipeDirection.pass) {
      state = state.copyWith(
        passedIds: {...state.passedIds, id},
        lastSwipe: () => (pandaId: id, matchId: null, slot: slot),
      );
      try {
        await _api.pass(id, await token());
      } catch (error) {
        if (!current()) return null;
        state = state.copyWith(
          passedIds: state.passedIds.difference({id}),
          error: userMessage(error, 'Could not save your pass.'),
        );
      }
      return null;
    }
    // Until the like settles, undo must not reach back to the swipe before it.
    state = state.copyWith(
      likingIds: {...state.likingIds, id},
      lastSwipe: () => null,
    );
    try {
      final match = await _api.like(
        id,
        await token(),
        superLike: direction == SwipeDirection.superlike,
      );
      if (!current()) return null;
      state = state.copyWith(likedIds: {...state.likedIds, id});
      // Blocked while the like was on its way: no match to announce.
      if (match != null &&
          ref.read(matchesProvider.notifier).addMatch(match, panda)) {
        state = state.copyWith(
          lastSwipe: () => (pandaId: id, matchId: match.id, slot: slot),
          justMatched: () => (match: match, panda: panda),
        );
      }
      return null;
    } catch (error) {
      if (!current()) return null;
      // The card returns to the deck, and so does its slot, so the ads don't shift.
      // An undo in the meantime may already have taken the count back.
      if (slot != null) {
        state = state.copyWith(consumed: max(0, state.consumed - 1));
      }
      final perk = limitPerk(error);
      if (perk == null) {
        state = state.copyWith(
          error: userMessage(error, 'Could not send your like. Try again.'),
        );
      }
      return perk;
    } finally {
      if (current()) {
        state = state.copyWith(likingIds: state.likingIds.difference({id}));
        // The server counts likes, so the remaining counts are read again.
        ref.read(subscriptionProvider.notifier).refresh();
      }
    }
  }

  Future<Perk?> undo() async {
    final last = state.lastSwipe;
    if (last == null || !state.canUndo) return null;
    if (ref.read(planProvider).left(Perk.undos) == 0) return Perk.undos;
    final current = guard();
    // Set before the first await: each undo call is charged.
    state = state.copyWith(undoBusy: true);
    try {
      await _api.undo(last.pandaId, await token());
    } catch (error) {
      if (!current()) return null;
      final perk = limitPerk(error);
      if (perk == null) {
        state = state.copyWith(
          error: userMessage(error, 'Could not undo. Try again.'),
        );
      }
      return perk;
    } finally {
      if (current()) {
        state = state.copyWith(undoBusy: false);
        ref.read(subscriptionProvider.notifier).refresh();
      }
    }
    if (!current()) return null;
    if (last.matchId case final matchId?) {
      ref.read(matchesProvider.notifier).undoMatch(matchId);
    }
    final id = {last.pandaId};
    state = state.copyWith(
      likedIds: state.likedIds.difference(id),
      passedIds: state.passedIds.difference(id),
      consumed: last.slot,
      returnedId: () => last.pandaId,
      lastSwipe: () => null,
    );
    return null;
  }

  // Start over: passed pandas come back.
  void resetPassed() => state = state.copyWith(passedIds: const {});

  Future<void> saveFilters(DiscoveryPreferences next) async {
    final current = guard();
    final error = await ref.read(discoveryProvider.notifier).save(next);
    if (error != null && current()) state = state.copyWith(error: error);
  }

  // A like from outside the deck ("Liked you"): no card moves and no popup is queued here.
  // Returns the match, or the plan limit or message that stopped it.
  Future<({Match? match, Perk? perk, String? error})> likeBack(
    Panda panda,
  ) async {
    final current = guard();
    const nothing = (match: null, perk: null, error: null);
    try {
      final match = await _api.like(panda.id, await token());
      if (!current()) return nothing;
      state = state.copyWith(likedIds: {...state.likedIds, panda.id});
      if (match == null ||
          !ref.read(matchesProvider.notifier).addMatch(match, panda)) {
        return nothing;
      }
      return (match: match, perk: null, error: null);
    } catch (error) {
      if (!current()) return nothing;
      final perk = limitPerk(error);
      return (
        match: null,
        perk: perk,
        error: perk == null
            ? userMessage(error, 'Could not send your like. Try again.')
            : null,
      );
    } finally {
      if (current()) ref.read(subscriptionProvider.notifier).refresh();
    }
  }

  void closeMatch() => state = state.copyWith(justMatched: () => null);
}

final deckProvider = NotifierProvider<DeckNotifier, Deck>(DeckNotifier.new);
