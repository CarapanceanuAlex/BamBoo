// What a banner says and where it leads, as expo/src/notifications.ts.
import '../models/notification.dart';
import '../models/settings.dart';
import '../router.dart' show Routes;
import 'shop.dart';
import 'tiers.dart';

// Free plan sees who liked you only while a flute is active.
bool canSeeWhoLiked(TierId tier, DateTime? likesUnlockedUntil, DateTime now) =>
    tierHasPerk(tier, Perk.whoLikedYou) ||
    isFluteActive(likesUnlockedUntil, now);

// Short and playful, like a game's notifications.
({String title, String body}) notificationText(
  AppNotification n,
  String? pandaName, {
  required bool canSeeWho,
}) {
  final name = pandaName ?? 'A panda';
  final count = n.count ?? 1;
  return switch (n.kind) {
    NotificationKind.match => (
      title: "It's a match! 🐼",
      body: '$name likes you too. Say hi before the bamboo runs out!',
    ),
    NotificationKind.message => (
      title: name,
      body: n.preview ?? 'Sent you a message.',
    ),
    NotificationKind.earnings => (
      title: '+${n.coins ?? 0} coins! 🪙',
      body: count > 1
          ? '$count pandas unlocked your posts.'
          : '$name unlocked your post.',
    ),
    NotificationKind.superLike => (
      title: '${canSeeWho ? name : 'Someone'} super-liked you ⭐',
      body: "Swipe now, they're waiting!",
    ),
  };
}

// Where a tap goes.
String notificationUrl(AppNotification n, {required bool canSeeWho}) =>
    switch (n.kind) {
      NotificationKind.match || NotificationKind.message => switch (n.matchId) {
        final id? => Routes.chat(id),
        null => Routes.matches,
      },
      NotificationKind.earnings => Routes.earnings,
      NotificationKind.superLike =>
        canSeeWho ? Routes.likes : Routes.paywallPage(perk: Perk.whoLikedYou),
    };

NotificationKey _setting(NotificationKind kind) => switch (kind) {
  NotificationKind.match => NotificationKey.newMatches,
  NotificationKind.message => NotificationKey.messages,
  NotificationKind.superLike => NotificationKey.superLikes,
  NotificationKind.earnings => NotificationKey.earnings,
};

// The toggles decide (on until loaded); never for the open chat or a blocked panda.
bool shouldNotify(
  AppNotification n,
  Map<NotificationKey, bool>? settings, {
  String? openChatId,
  Set<String> blockedIds = const {},
}) {
  if (!(settings?[_setting(n.kind)] ?? true)) return false;
  if (blockedIds.contains(n.pandaId)) return false;
  return n.kind != NotificationKind.message ||
      n.matchId == null ||
      n.matchId != openChatId;
}

// Several earnings arriving together become one; the last one's id stands for the group.
List<AppNotification> groupEarnings(List<AppNotification> events) {
  final earnings = [
    for (final e in events)
      if (e.kind == NotificationKind.earnings) e,
  ];
  if (earnings.length < 2) return events;
  return [
    for (final e in events)
      if (e.kind != NotificationKind.earnings) e,
    AppNotification(
      id: earnings.last.id,
      kind: NotificationKind.earnings,
      coins: earnings.fold<int>(0, (sum, e) => sum + (e.coins ?? 0)),
      count: earnings.fold<int>(0, (sum, e) => sum + (e.count ?? 1)),
    ),
  ];
}
