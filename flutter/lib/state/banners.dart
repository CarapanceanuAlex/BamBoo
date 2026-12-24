import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../logic/emojis.dart';
import '../logic/notifications.dart';
import '../models/match.dart';
import '../models/notification.dart';
import '../models/panda.dart';
import '../router.dart' show Routes;
import 'earnings.dart';
import 'likes.dart';
import 'matches.dart';
import 'pandas.dart';
import 'subscription.dart';
import 'toggles.dart';
import 'user_scope.dart';
import 'wallet.dart';

typedef BannerItem = ({
  String id,
  NotificationKind kind,
  String title,
  String body,
  String url,
  // Left out when the plan may not see who it is.
  Panda? panda,
  String? pandaId,
});

const _maxQueue = 5;

// One user's waiting banners, first on screen. Events come from the backend's feed; new messages
// are read off the matches list.
class BannersNotifier extends Notifier<List<BannerItem>>
    with UserScoped<List<BannerItem>> {
  // The newest event read from the feed.
  String? _cursor;
  // The first read only sets the cursor: what happened before the app opened is not news.
  bool _baselined = false;
  bool _polling = false;
  // Asked for while a poll was in flight.
  bool _again = false;
  // Each match in the list, with the time of its newest unread message.
  final _seen = <String, DateTime?>{};
  bool _matchesSeen = false;

  @override
  List<BannerItem> build() {
    _cursor = null;
    _baselined = false;
    _polling = false;
    _again = false;
    _seen.clear();
    _matchesSeen = false;
    if (watchUser() != null) {
      // Loaded from the start, so the first events already follow the toggles.
      ref.listen(notificationsProvider, (_, _) {});
      ref.listen(matchesProvider, (_, matches) => _onMatches(matches));
      _noteMatches(ref.read(matchesProvider));
    }
    return const [];
  }

  // Never overlaps, never throws. `again`: a poll in flight may have been asked before the app was
  // suspended, so another follows it.
  Future<void> poll({bool again = false}) async {
    if (_polling) {
      _again |= again;
      return;
    }
    _polling = true;
    final current = guard();
    try {
      final events = await ref
          .read(apiClientProvider)
          .getNotifications(await token(), after: _cursor);
      if (!current()) return;
      if (events.isNotEmpty) _cursor = events.last.id;
      final first = !_baselined;
      _baselined = true;
      // Brings new matches and messages, which only reach this device by asking.
      await ref.read(matchesProvider.notifier).sync();
      if (!current() || first || events.isEmpty) return;
      if (events.any((e) => e.kind == NotificationKind.earnings)) {
        ref.read(walletStoreProvider.notifier).refresh();
        ref.invalidate(earningsProvider);
      }
      // So the page a super-like banner opens already holds that panda.
      if (events.any((e) => e.kind == NotificationKind.superLike)) {
        ref.read(likesProvider.notifier).refresh();
      }
      _show(events);
    } catch (error) {
      // Quiet: the next poll tries again.
      debugPrint('Could not read notifications: ${error.runtimeType}');
    } finally {
      if (current()) {
        _polling = false;
        if (_again) {
          _again = false;
          poll();
        }
      }
    }
  }

  // The matches already there are not news.
  bool _noteMatches(Matches matches) {
    if (matches.status != MatchesStatus.ready || _matchesSeen) return false;
    _matchesSeen = true;
    for (final match in matches.matches) {
      _seen[match.id] = match.lastMessageAt;
    }
    return true;
  }

  // Unread messages with a newer time, not yet seen in the chat, are news from the other side: the
  // count may stay the same when some were read elsewhere. A match new to the list brings its
  // history, not a new message.
  void _onMatches(Matches matches) {
    // A blocked panda's waiting banners go at once.
    if (state.any((b) => matches.blockedIds.contains(b.pandaId))) {
      state = [
        for (final banner in state)
          if (!matches.blockedIds.contains(banner.pandaId)) banner,
      ];
    }
    if (matches.status != MatchesStatus.ready || _noteMatches(matches)) return;
    final events = <AppNotification>[];
    for (final Match match in matches.matches) {
      final known = _seen.containsKey(match.id);
      final before = _seen[match.id];
      final at = match.lastMessageAt;
      final unread = match.unreadCount;
      final newer = at != null && (before == null || at.isAfter(before));
      // Only unread times count, so a send of mine (timed by this phone) sets none.
      _seen[match.id] = unread > 0 && newer ? at : before;
      if (!known || unread == 0 || !newer) continue;
      final seen = ref.read(matchesProvider.notifier).seenUpTo(match.id);
      if (seen != null && !at.isAfter(seen)) continue;
      events.add(
        AppNotification(
          id: 'msg-${match.id}-${at.microsecondsSinceEpoch}',
          kind: NotificationKind.message,
          pandaId: match.pandaId,
          matchId: match.id,
          preview: match.lastMessage == null
              ? null
              : spokenText(match.lastMessage!),
        ),
      );
    }
    if (events.isNotEmpty) _show(events);
  }

  void _show(List<AppNotification> events) {
    final tier = ref.read(planProvider).tier;
    final canSeeWho = canSeeWhoLiked(
      tier,
      ref.read(walletProvider)?.likesUnlockedUntil,
      DateTime.now(),
    );
    final settings = ref.read(notificationsProvider).value;
    final matches = ref.read(matchesProvider);
    final openChatId = ref.read(matchesProvider.notifier).openChatId;
    final allowed = groupEarnings([
      for (final event in events)
        if (shouldNotify(
          event,
          settings,
          openChatId: openChatId,
          blockedIds: matches.blockedIds,
        ))
          event,
    ]);
    if (allowed.isEmpty) return;
    final pandas = ref.read(pandasProvider);
    final queue = [
      ...state,
      for (final n in allowed) _banner(n, pandas[n.pandaId], canSeeWho),
    ];
    state = queue.length > _maxQueue
        ? queue.sublist(queue.length - _maxQueue)
        : queue;
  }

  BannerItem _banner(AppNotification n, Panda? panda, bool canSeeWho) {
    final (:title, :body) = notificationText(
      n,
      panda?.name,
      canSeeWho: canSeeWho,
    );
    // Free without a flute never learns who super-liked: no name, no avatar.
    final hidden = n.kind == NotificationKind.superLike && !canSeeWho;
    return (
      id: n.id,
      kind: n.kind,
      title: title,
      body: body,
      url: notificationUrl(n, canSeeWho: canSeeWho),
      panda: hidden ? null : panda,
      pandaId: hidden ? null : n.pandaId,
    );
  }

  // An opened chat shows its messages itself.
  void dropChat(String matchId) => state = [
    for (final banner in state)
      if (banner.kind != NotificationKind.message ||
          banner.url != Routes.chat(matchId))
        banner,
  ];

  void dismiss(String id) => state = [
    for (final banner in state)
      if (banner.id != id) banner,
  ];
}

final bannersProvider = NotifierProvider<BannersNotifier, List<BannerItem>>(
  BannersNotifier.new,
);
