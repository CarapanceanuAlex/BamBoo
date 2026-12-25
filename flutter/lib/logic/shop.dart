// The shop's catalogue, same values as expo/src/shop.ts. The backend enforces them.
import 'tiers.dart';

// Panda coins are the only thing bought with money. The name is what POST /payments takes.
enum CoinPack {
  small(60, 1.99),
  medium(200, 4.99, tag: 'Popular'),
  large(500, 9.99, tag: 'Best value', best: true);

  const CoinPack(this.coins, this.price, {this.tag, this.best = false});

  final int coins;
  final double price;
  final String? tag;
  final bool best;

  String get priceLabel => '€${price.toStringAsFixed(2)}';
}

enum ExchangeKind { bamboo, lantern, flute }

// What coins buy. The bigger bamboo bundle is the better rate.
enum ExchangeItem {
  bamboo50(ExchangeKind.bamboo, 50, 10),
  bamboo220(ExchangeKind.bamboo, 220, 40),
  lantern(ExchangeKind.lantern, 1, 30),
  flute(ExchangeKind.flute, 1, 60);

  const ExchangeItem(this.kind, this.quantity, this.cost);

  final ExchangeKind kind;
  final int quantity;
  // In coins.
  final int cost;

  String get label => switch (kind) {
    ExchangeKind.bamboo => '$quantity bamboo',
    ExchangeKind.lantern => 'Lantern',
    ExchangeKind.flute => 'Flute',
  };

  String get note => switch (kind) {
    ExchangeKind.bamboo => 'Spend it on extra super-likes and undos.',
    ExchangeKind.lantern =>
      'A 30-minute boost: your profile is shown first. Any plan.',
    ExchangeKind.flute => 'See who liked you for 24 hours. Any plan.',
  };
}

// What bamboo buys: extras used once the daily tier limit is reached.
enum ShopItem {
  superLike1(Perk.superLikes, 1, 15),
  superLike3(Perk.superLikes, 3, 40),
  undo1(Perk.undos, 1, 5),
  undo5(Perk.undos, 5, 20);

  const ShopItem(this.kind, this.quantity, this.cost);

  final Perk kind;
  final int quantity;
  // In bamboo.
  final int cost;

  String get label {
    final what = kind == Perk.superLikes ? 'super-like' : 'undo';
    return '$quantity extra $what${quantity > 1 ? 's' : ''}';
  }
}

const dailyBamboo = 5;

// Credited when the user moves to that plan.
int monthlyBonus(TierId tier) => switch (tier) {
  TierId.free => 0,
  TierId.plus => 50,
  TierId.premium => 150,
};

bool isFluteActive(DateTime? until, DateTime now) =>
    until != null && until.isAfter(now);

// Time left until the next claim, e.g. "5 h 20 min"; empty when unknown.
String untilReset(DateTime? at, DateTime now) {
  if (at == null) return '';
  final left = at.difference(now);
  final minutes = left.isNegative ? 0 : (left.inSeconds / 60).ceil();
  final hours = minutes ~/ 60;
  return hours > 0 ? '$hours h ${minutes % 60} min' : '$minutes min';
}
