// One event worth a banner. Messages are made on the device, the rest come from the backend.
enum NotificationKind { match, superLike, earnings, message }

class AppNotification {
  const AppNotification({
    required this.id,
    required this.kind,
    this.pandaId,
    this.matchId,
    this.preview,
    this.coins,
    this.count,
  });

  factory AppNotification.fromJson(Object? json) {
    if (json case {'id': final String id, 'kind': final String kind}) {
      final map = json as Map;
      final known = NotificationKind.values.asNameMap()[kind];
      T? optional<T>(String key) {
        final value = map[key];
        if (value == null || value is T) return value as T?;
        throw FormatException('Invalid $key');
      }

      if (known != null) {
        return AppNotification(
          id: id,
          kind: known,
          pandaId: optional<String>('pandaId'),
          matchId: optional<String>('matchId'),
          preview: optional<String>('preview'),
          coins: optional<num>('coins')?.toInt(),
          count: optional<num>('count')?.toInt(),
        );
      }
    }
    throw const FormatException('Invalid notification');
  }

  final String id;
  final NotificationKind kind;
  final String? pandaId;
  final String? matchId;
  // A message's words, as the Matches list shows them.
  final String? preview;
  // My share of unlocks, and how many of them this stands for.
  final int? coins;
  final int? count;
}
