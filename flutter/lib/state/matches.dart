import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import '../models/match.dart';
import '../models/panda.dart';
import 'pandas.dart';
import 'user_scope.dart';

enum MatchesStatus { loading, ready, error }

@immutable
class Matches {
  const Matches({
    this.status = MatchesStatus.loading,
    this.matches = const [],
    this.blockedIds = const {},
    this.unmatchedIds = const {},
    this.unblockingIds = const {},
    this.unblockedIds = const {},
    this.blocksSaved = 0,
    this.safetyError,
  });

  final MatchesStatus status;
  // In the server's order, new ones first.
  final List<Match> matches;
  // Hidden everywhere.
  final Set<String> blockedIds;
  final Set<String> unmatchedIds;
  // Being unblocked: off the blocked list, but still hidden until the server agrees.
  final Set<String> unblockingIds;
  // Unblocked since the app started, so Discover can fetch them again.
  final Set<String> unblockedIds;
  // Counts blocks the server has taken, for reads that depend on them.
  final int blocksSaved;
  // Set when a block, unblock or unmatch failed; screens show it until dismissed.
  final String? safetyError;

  // Pandas Discover should never show again.
  Set<String> get goneIds => {...blockedIds, ...unmatchedIds};

  Match? match(String id) => matches.where((m) => m.id == id).firstOrNull;

  Matches copyWith({
    MatchesStatus? status,
    List<Match>? matches,
    Set<String>? blockedIds,
    Set<String>? unmatchedIds,
    Set<String>? unblockingIds,
    Set<String>? unblockedIds,
    int? blocksSaved,
    String? Function()? safetyError,
  }) => Matches(
    status: status ?? this.status,
    matches: matches ?? this.matches,
    blockedIds: blockedIds ?? this.blockedIds,
    unmatchedIds: unmatchedIds ?? this.unmatchedIds,
    unblockingIds: unblockingIds ?? this.unblockingIds,
    unblockedIds: unblockedIds ?? this.unblockedIds,
    blocksSaved: blocksSaved ?? this.blocksSaved,
    safetyError: safetyError == null ? this.safetyError : safetyError(),
  );
}

// One user's matches and blocks.
class MatchesNotifier extends Notifier<Matches> with UserScoped<Matches> {
  // Counts changes made on this device; a list read from before one is stale.
  int _edits = 0;
  Future<void>? _syncing;
  // The chat on screen: its messages count as read.
  String? _open;
  // Chats whose read mark failed, to be sent again.
  final _owedReads = <String>{};
  // The newest message seen in each chat, by the server's clock.
  final _seen = <String, DateTime>{};

  @override
  Matches build() {
    _syncing = null;
    _open = null;
    _owedReads.clear();
    _seen.clear();
    if (watchUser() != null) _load();
    return const Matches();
  }

  ApiClient get _api => ref.read(apiClientProvider);

  void _remember(Iterable<Panda?> pandas) =>
      ref.read(pandasProvider.notifier).remember(pandas.nonNulls);

  // A match as just listed: the open chat's messages count as read.
  Match _onScreen(Match match) {
    if (match.id != _open) return match;
    final at = match.lastMessageAt;
    if (at != null && match.unreadCount > 0) saw(match.id, at);
    return match.copyWith(unreadCount: 0);
  }

  void saw(String matchId, DateTime at) {
    final before = _seen[matchId];
    if (before == null || at.isAfter(before)) _seen[matchId] = at;
  }

  DateTime? seenUpTo(String matchId) => _seen[matchId];

  Future<void> _load() async {
    final current = guard();
    try {
      final access = await token();
      final matches = _api.listMatches(access);
      final blocks = _api.listBlocks(access);
      await Future.wait([matches, blocks]);
      final list = await matches;
      final blocked = await blocks;
      if (!current()) return;
      _remember([
        for (final match in list) match.panda,
        for (final block in blocked) block.panda,
      ]);
      final blockedIds = {
        ...state.blockedIds,
        for (final block in blocked) block.pandaId,
      };
      final ids = {for (final match in list) match.id};
      final gone = {...blockedIds, ...state.unmatchedIds};
      state = state.copyWith(
        status: MatchesStatus.ready,
        blockedIds: blockedIds,
        matches: [
          // Made on this device while the list was on its way.
          ...state.matches.where((m) => !ids.contains(m.id)),
          ...list,
        ].where((m) => !gone.contains(m.pandaId)).map(_onScreen).toList(),
      );
    } catch (error) {
      debugPrint('Could not load matches: $error');
      if (current()) state = state.copyWith(status: MatchesStatus.error);
    }
  }

  Future<void> reload() {
    state = state.copyWith(status: MatchesStatus.loading);
    return _load();
  }

  // Matches and messages the other side made only reach this device by asking. Never overlaps.
  // After a failed first load it loads instead.
  Future<void> sync() {
    if (state.status == MatchesStatus.loading) return Future.value();
    final running = _syncing;
    if (running != null) return running;
    late final Future<void> next;
    final read = state.status == MatchesStatus.ready ? _sync() : _load();
    next = read.whenComplete(() {
      if (identical(_syncing, next)) _syncing = null;
    });
    return _syncing = next;
  }

  Future<void> _sync() async {
    final current = guard();
    final edits = _edits;
    try {
      final list = await _api.listMatches(await token());
      // A like, send or unmatch raced the read: the next round catches up.
      if (!current() || edits != _edits) return;
      _remember([for (final match in list) match.panda]);
      final gone = state.goneIds;
      state = state.copyWith(
        matches: [
          for (final match in list)
            if (!gone.contains(match.pandaId)) _onScreen(match),
        ],
      );
    } catch (error) {
      // Quiet: the next round tries again.
      debugPrint('Could not sync matches: $error');
    }
  }

  // False when the panda was blocked while the like was on its way; the match is then removed.
  bool addMatch(Match match, Panda panda) {
    if (state.blockedIds.contains(panda.id)) {
      _delete(match.id);
      return false;
    }
    _remember([panda]);
    if (state.match(match.id) == null) {
      _edits++;
      state = state.copyWith(matches: [match, ...state.matches]);
    }
    return true;
  }

  Future<void> _delete(String matchId) async {
    try {
      await _api.deleteMatch(matchId, await token());
    } catch (error) {
      debugPrint('Could not remove the match: $error');
    }
  }

  Match? _drop(String id) {
    final match = state.match(id);
    if (match == null) return null;
    _edits++;
    state = state.copyWith(
      matches: [
        for (final other in state.matches)
          if (other.id != id) other,
      ],
    );
    return match;
  }

  void _restore(Match match) {
    if (state.match(match.id) != null) return;
    _edits++;
    state = state.copyWith(matches: [match, ...state.matches]);
  }

  // Undo: the server already dropped it, and the panda may show again.
  void undoMatch(String id) => _drop(id);

  // The server says the chat is gone: the other side unmatched or blocked.
  void markGone(String id) {
    final match = _drop(id);
    if (match == null) return;
    state = state.copyWith(
      unmatchedIds: {...state.unmatchedIds, match.pandaId},
    );
  }

  // Unmatch.
  Future<void> removeMatch(String id) async {
    final match = state.match(id);
    if (match == null) return;
    final current = guard();
    markGone(id);
    try {
      await _api.deleteMatch(id, await token());
    } catch (error) {
      // Already gone on the server.
      if (!current() || (error is ApiError && error.status == 404)) return;
      state = state.copyWith(
        unmatchedIds: state.unmatchedIds.difference({match.pandaId}),
        safetyError: () => 'Could not unmatch. Nothing was changed.',
      );
      _restore(match);
    }
  }

  // Hides the panda and drops the match at once; puts both back if the server refuses.
  Future<Object?> _hide(
    String pandaId,
    Future<void> Function(String token) send,
  ) async {
    if (state.blockedIds.contains(pandaId)) return null;
    final current = guard();
    final match = state.matches.where((m) => m.pandaId == pandaId).firstOrNull;
    _edits++;
    state = state.copyWith(
      blockedIds: {...state.blockedIds, pandaId},
      unblockedIds: state.unblockedIds.difference({pandaId}),
    );
    if (match != null) _drop(match.id);
    try {
      await send(await token());
      if (current()) {
        state = state.copyWith(blocksSaved: state.blocksSaved + 1);
      }
      return null;
    } catch (error) {
      if (!current()) return null;
      _edits++;
      state = state.copyWith(
        blockedIds: state.blockedIds.difference({pandaId}),
      );
      if (match != null) _restore(match);
      return error;
    }
  }

  Future<void> blockPanda(String pandaId) async {
    final current = guard();
    final error = await _hide(pandaId, (token) => _api.block(pandaId, token));
    if (error != null && current()) {
      state = state.copyWith(
        safetyError: () => 'Could not block or report. Nothing was changed.',
      );
    }
  }

  // Null when saved, else why not, for the report page to show.
  Future<String?> reportPanda(
    String pandaId,
    String reason, {
    String? details,
  }) async {
    final error = await _hide(
      pandaId,
      (token) => _api.reportPanda(pandaId, reason, token, details: details),
    );
    return error == null ? null : userMessage(error);
  }

  // The old match and chat stay deleted.
  Future<void> unblockPanda(String pandaId) async {
    if (!state.blockedIds.contains(pandaId) ||
        state.unblockingIds.contains(pandaId)) {
      return;
    }
    final current = guard();
    final id = {pandaId};
    state = state.copyWith(
      unblockingIds: {...state.unblockingIds, pandaId},
      safetyError: () => null,
    );
    try {
      await _api.unblock(pandaId, await token());
      if (!current()) return;
      _edits++;
      state = state.copyWith(
        unblockingIds: state.unblockingIds.difference(id),
        blockedIds: state.blockedIds.difference(id),
        unmatchedIds: state.unmatchedIds.difference(id),
        unblockedIds: {...state.unblockedIds, pandaId},
      );
    } catch (error) {
      if (!current()) return;
      state = state.copyWith(
        unblockingIds: state.unblockingIds.difference(id),
        safetyError: () => userMessage(error, 'Could not unblock.'),
      );
    }
  }

  void dismissSafetyError() => state = state.copyWith(safetyError: () => null);

  // A message sent or received on this device moves the preview along.
  void touch(String matchId, String preview, DateTime at, {int? unreadCount}) {
    final match = state.match(matchId);
    if (match == null) return;
    _edits++;
    state = state.copyWith(
      matches: [
        for (final other in state.matches)
          other.id == matchId
              ? other.copyWith(
                  lastMessage: preview,
                  lastMessageAt: at,
                  unreadCount: unreadCount,
                )
              : other,
      ],
    );
  }

  String? get openChatId => _open;

  bool isOpen(String matchId) => _open == matchId;

  void setOpenChat(String matchId) {
    _open = matchId;
    final match = state.match(matchId);
    if (match != null && match.unreadCount > 0) {
      _edits++;
      state = state.copyWith(
        matches: [
          for (final other in state.matches)
            other.id == matchId ? other.copyWith(unreadCount: 0) : other,
        ],
      );
    }
    markRead(matchId);
  }

  // Clears only if this chat is still the open one, so a late cleanup can't wipe a newer chat.
  void clearOpenChat(String matchId) {
    if (_open == matchId) _open = null;
  }

  bool owesRead(String matchId) => _owedReads.contains(matchId);

  Future<void> markRead(String matchId) async {
    final current = guard();
    _owedReads.remove(matchId);
    try {
      final access = await token();
      if (current()) await _api.markMatchRead(matchId, access);
    } catch (error) {
      debugPrint('Could not mark chat read: $error');
      if (current()) _owedReads.add(matchId);
    }
  }
}

final matchesProvider = NotifierProvider<MatchesNotifier, Matches>(
  MatchesNotifier.new,
);
