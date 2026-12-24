import '../logic/payments.dart';
import '../logic/shop.dart';
import '../logic/tiers.dart';

// What POST /payments answers.
typedef Checkout = ({String paymentId, String checkoutUrl});

// GET /payments/{id}; the backend leaves out whichever of tier and pack does not apply.
typedef PaymentResult = ({PaymentStatus status, TierId? tier, CoinPack? pack});

Checkout checkoutFromJson(Object? json) => switch (json) {
  {'paymentId': final String id, 'checkoutUrl': final String url}
      when id.isNotEmpty =>
    (paymentId: id, checkoutUrl: url),
  _ => throw const FormatException('Invalid checkout'),
};

PaymentResult paymentFromJson(Object? json) {
  if (json case {'status': final String name}) {
    final status = PaymentStatus.values.asNameMap()[name];
    if (status != null) {
      final map = json as Map;
      return (
        status: status,
        tier: TierId.values.asNameMap()[map['tier']],
        pack: CoinPack.values.asNameMap()[map['pack']],
      );
    }
  }
  throw const FormatException('Invalid payment');
}
