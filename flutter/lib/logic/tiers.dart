// The paid tiers, same numbers and copy as expo/src/tiers.ts. The backend enforces them.
import 'shop.dart';

enum TierId {
  free('Free', 0),
  plus('Bamboo+', 4.99),
  premium('Bamboo Premium', 14.99);

  const TierId(this.label, this.priceMonthly);

  final String label;
  final double priceMonthly;
}

// Paid features; the first three are also the counted daily limits.
enum Perk {
  likes(
    TierId.plus,
    'Likes',
    'Like every panda you fancy, without running out.',
  ),
  superLikes(
    TierId.plus,
    'Super-likes',
    'Stand out: a super-like tells them you really mean it.',
  ),
  undos(TierId.plus, 'Undo', 'Swiped too fast? Bring the last panda back.'),
  whoLikedYou(
    TierId.plus,
    'See who liked you',
    'See every panda who already liked you, and match in one tap.',
  ),
  noAds(
    TierId.plus,
    'No ads',
    'Just pandas in your deck, no ad cards in between.',
  ),
  impostorRadar(
    TierId.premium,
    'Impostor radar',
    'A hint on red pandas posing as giants, so you can report them.',
  ),
  bambooBonus(
    TierId.plus,
    'Monthly bamboo',
    'Fresh bamboo lands in your wallet every month.',
  ),
  boost(
    TierId.premium,
    'Weekly boost',
    'Be shown first to nearby pandas for 30 minutes, once a week.',
  ),
  goldSeal(
    TierId.premium,
    'Gold seal on your card',
    'A gold seal on your card shows everyone you are Premium.',
  );

  const Perk(this.unlockedBy, this.label, this.pitch);

  // The cheapest tier that lifts this limit or adds this perk.
  final TierId unlockedBy;
  final String label;
  // One line on what it does for you.
  final String pitch;

  // What a tier gets, as shown on the paywall; null = not included.
  String? valueFor(TierId tier) {
    switch (this) {
      case likes || superLikes || undos:
        final max = dailyLimit(tier, this);
        return max == null ? 'Unlimited' : '$max per day';
      case bambooBonus:
        return tierHasPerk(tier, this)
            ? '${monthlyBonus(tier)} bamboo every month'
            : null;
      case boost:
        return tierHasPerk(tier, this) ? '30 min, once a week' : null;
      case whoLikedYou || noAds || impostorRadar || goldSeal:
        return tierHasPerk(tier, this) ? 'Included' : null;
    }
  }
}

enum SwipeDirection {
  like,
  pass,
  superlike;

  // The daily limit a swipe spends; passes are free. A super-like does not spend a like.
  Perk? get limit => switch (this) {
    like => Perk.likes,
    superlike => Perk.superLikes,
    pass => null,
  };
}

// Daily limits; null = unlimited.
int? dailyLimit(TierId tier, Perk kind) => switch ((tier, kind)) {
  (TierId.free, Perk.likes) => 50,
  (TierId.free, Perk.superLikes) => 1,
  (TierId.free, Perk.undos) => 1,
  (TierId.plus, Perk.superLikes) => 5,
  _ => null,
};

bool tierHasPerk(TierId tier, Perk perk) => tier.index >= perk.unlockedBy.index;

class Usage {
  const Usage({
    required this.likes,
    required this.superLikes,
    required this.undos,
    required this.resetsAt,
  });

  final int likes;
  final int superLikes;
  final int undos;
  // Local midnight, when the counters go back to 0.
  final DateTime resetsAt;

  int of(Perk kind) => switch (kind) {
    Perk.likes => likes,
    Perk.superLikes => superLikes,
    Perk.undos => undos,
    _ => 0,
  };
}

// Remaining uses today; null = unlimited.
int? remaining(TierId tier, Usage usage, Perk kind) {
  final max = dailyLimit(tier, kind);
  if (max == null) return null;
  final left = max - usage.of(kind);
  return left < 0 ? 0 : left;
}

DateTime nextMidnight(DateTime now) {
  final local = now.toLocal();
  return DateTime(local.year, local.month, local.day + 1);
}

// Counters from a past day start over.
Usage currentUsage(Usage usage, DateTime now) => now.isBefore(usage.resetsAt)
    ? usage
    : Usage(likes: 0, superLikes: 0, undos: 0, resetsAt: nextMidnight(now));

// The weekly boost: when the next one opens, and until when one is running.
typedef Boost = ({DateTime availableAt, DateTime? activeUntil});

enum BoostPhase { active, cooldown, ready }

({BoostPhase phase, Duration left}) boostPhase(Boost boost, DateTime now) {
  final until = boost.activeUntil;
  if (until != null && until.isAfter(now)) {
    return (phase: BoostPhase.active, left: until.difference(now));
  }
  if (boost.availableAt.isAfter(now)) {
    return (
      phase: BoostPhase.cooldown,
      left: boost.availableAt.difference(now),
    );
  }
  return (phase: BoostPhase.ready, left: Duration.zero);
}

// "29:05" under an hour, "2d 4h" above.
String formatCountdown(Duration left) {
  final total = left.isNegative ? 0 : (left.inMilliseconds / 1000).ceil();
  if (total >= 3600) {
    final days = total ~/ 86400;
    final hours = total % 86400 ~/ 3600;
    return days > 0 ? '${days}d ${hours}h' : '${hours}h ${total % 3600 ~/ 60}m';
  }
  String two(int value) => '$value'.padLeft(2, '0');
  return '${two(total ~/ 60)}:${two(total % 60)}';
}

String formatPrice(TierId tier) => tier == TierId.free
    ? 'Free'
    : '€${tier.priceMonthly.toStringAsFixed(2)}/month';
