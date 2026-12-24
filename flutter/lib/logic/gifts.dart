import '../models/message.dart';

// Most of one item per gift, as the backend allows.
const maxGiftCount = 99;

String giftName(GiftKind kind, {required bool one}) => switch (kind) {
  GiftKind.bamboo => 'bamboo',
  GiftKind.lantern => one ? 'lantern' : 'lanterns',
  GiftKind.flute => one ? 'flute' : 'flutes',
};

String giftLabel(GiftKind kind) {
  final name = giftName(kind, one: true);
  return name[0].toUpperCase() + name.substring(1);
}

// "1 lantern", "2 flutes".
String giftAmount(Gift gift) =>
    '${gift.count} ${giftName(gift.kind, one: gift.count == 1)}';
