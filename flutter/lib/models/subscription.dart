import '../logic/tiers.dart';

class Subscription {
  const Subscription({
    required this.tier,
    required this.usage,
    required this.boost,
    this.renewsAt,
  });

  factory Subscription.fromJson(Object? json) {
    if (json
        case {
          'tier': final String tier,
          'renewsAt': final Object? renews,
          'usage': {
            'likes': final num likes,
            'superLikes': final num superLikes,
            'undos': final num undos,
            'resetsAt': final String resetsAt,
          },
          'boost': {
            'availableAt': final String availableAt,
            'activeUntil': final Object? until,
          },
        }
        when (renews == null || renews is String) &&
            (until == null || until is String)) {
      final id = TierId.values.asNameMap()[tier];
      if (id != null) {
        return Subscription(
          tier: id,
          renewsAt: renews == null ? null : DateTime.parse(renews as String),
          usage: Usage(
            likes: likes.toInt(),
            superLikes: superLikes.toInt(),
            undos: undos.toInt(),
            resetsAt: DateTime.parse(resetsAt),
          ),
          boost: (
            availableAt: DateTime.parse(availableAt),
            activeUntil: until == null ? null : DateTime.parse(until as String),
          ),
        );
      }
    }
    throw const FormatException('Invalid subscription');
  }

  final TierId tier;
  // Null on Free.
  final DateTime? renewsAt;
  final Usage usage;
  final Boost boost;
}
