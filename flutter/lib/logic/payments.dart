// Payment rules, as expo/src/payments.ts.
import '../router.dart' show Routes;
import 'shop.dart';
import 'tiers.dart';

// The scheme and host of the app's own links (Android manifest, iOS plist).
const _appLink = 'bamboo://com.bamboo.flutter';

enum PaymentKind {
  plan,
  pack;

  // Where Mollie sends the customer back to.
  String get returnUrl =>
      '$_appLink${this == plan ? Routes.paywall : Routes.shop}';
}

enum PaymentStatus { open, paid, failed, canceled, expired }

// A plan or a coin pack, never both.
sealed class Product {
  const Product();

  PaymentKind get kind;
}

class PlanProduct extends Product {
  const PlanProduct(this.tier) : assert(tier != TierId.free);

  final TierId tier;

  @override
  PaymentKind get kind => PaymentKind.plan;
}

class PackProduct extends Product {
  const PackProduct(this.pack);

  final CoinPack pack;

  @override
  PaymentKind get kind => PaymentKind.pack;
}
