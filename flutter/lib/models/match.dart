import 'panda.dart';

class Match {
  const Match({
    required this.id,
    required this.pandaId,
    required this.matchedAt,
    this.superLike = false,
    this.unreadCount = 0,
    this.lastMessage,
    this.lastMessageAt,
    this.panda,
  });

  factory Match.fromJson(Object? json) {
    if (json case {
      'id': final String id,
      'pandaId': final String pandaId,
      'matchedAt': final String matchedAt,
      'unreadCount': final num unreadCount,
    }) {
      final map = json as Map;
      final lastMessage = map['lastMessage'];
      final lastMessageAt = map['lastMessageAt'];
      if ((lastMessage == null || lastMessage is String) &&
          (lastMessageAt == null || lastMessageAt is String)) {
        return Match(
          id: id,
          pandaId: pandaId,
          matchedAt: DateTime.parse(matchedAt),
          superLike: map['superLike'] == true,
          unreadCount: unreadCount.toInt(),
          lastMessage: lastMessage as String?,
          lastMessageAt: lastMessageAt == null
              ? null
              : DateTime.parse(lastMessageAt as String),
          panda: map['panda'] == null ? null : Panda.fromJson(map['panda']),
        );
      }
    }
    throw const FormatException('Invalid match');
  }

  final String id;
  final String pandaId;
  final DateTime matchedAt;
  // Matched by a super-like.
  final bool superLike;
  // Messages from the other side you haven't read.
  final int unreadCount;
  final String? lastMessage;
  final DateTime? lastMessageAt;
  // Sent along by the matches list only.
  final Panda? panda;

  Match copyWith({
    int? unreadCount,
    String? lastMessage,
    DateTime? lastMessageAt,
  }) => Match(
    id: id,
    pandaId: pandaId,
    matchedAt: matchedAt,
    superLike: superLike,
    unreadCount: unreadCount ?? this.unreadCount,
    lastMessage: lastMessage ?? this.lastMessage,
    lastMessageAt: lastMessageAt ?? this.lastMessageAt,
    panda: panda,
  );
}
