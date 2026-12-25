// GET /me/wallet.
class Wallet {
  const Wallet({
    required this.coins,
    required this.bamboo,
    required this.extraSuperLikes,
    required this.extraUndos,
    this.nextDailyClaimAt,
    this.lanterns = 0,
    this.flutes = 0,
    this.likesUnlockedUntil,
  });

  factory Wallet.fromJson(Object? json) {
    if (json
        case {
          'coins': final num coins,
          'bamboo': final num bamboo,
          'extraSuperLikes': final num extraSuperLikes,
          'extraUndos': final num extraUndos,
          'lanterns': final num lanterns,
          'flutes': final num flutes,
          'likesUnlockedUntil': final Object? unlocked,
          'nextDailyClaimAt': final Object? claim,
        }
        when (claim == null || claim is String) &&
            (unlocked == null || unlocked is String)) {
      return Wallet(
        coins: coins.toInt(),
        bamboo: bamboo.toInt(),
        extraSuperLikes: extraSuperLikes.toInt(),
        extraUndos: extraUndos.toInt(),
        lanterns: lanterns.toInt(),
        flutes: flutes.toInt(),
        likesUnlockedUntil: unlocked == null
            ? null
            : DateTime.parse(unlocked as String),
        nextDailyClaimAt: claim == null
            ? null
            : DateTime.parse(claim as String),
      );
    }
    throw const FormatException('Invalid wallet');
  }

  final int coins;
  final int bamboo;
  // Bought extras, used after the daily limit.
  final int extraSuperLikes;
  final int extraUndos;
  // Null when today's free claim is open.
  final DateTime? nextDailyClaimAt;
  final int lanterns;
  final int flutes;
  // A played flute shows who liked you until then.
  final DateTime? likesUnlockedUntil;

  bool get canClaim => !(nextDailyClaimAt?.isAfter(DateTime.now()) ?? false);
}
