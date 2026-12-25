import '../models/panda.dart';
import 'tiers.dart';

// Free-plan ads in the swipe deck: every 6th card, alternating a plan ad and a shop ad.
const adEvery = 6;

sealed class DeckItem {
  const DeckItem(this.key);

  final String key;
}

class PandaItem extends DeckItem {
  PandaItem(this.panda) : super(panda.id);

  final Panda panda;
}

class AdItem extends DeckItem {
  const AdItem(super.key, this.planTier);

  // Null for a Shop ad.
  final TierId? planTier;
}

// `consumed` counts the cards already swiped off this deck (ads too), so a card keeps its slot
// (and so its ad or panda role and its key) as the deck shrinks. Never ends on an ad.
List<DeckItem> deckWithAds(
  List<Panda> pandas, {
  required bool enabled,
  int consumed = 0,
}) {
  final items = <DeckItem>[];
  var slot = consumed;
  for (final panda in pandas) {
    while (enabled && (slot + 1) % adEvery == 0) {
      final n = slot ~/ adEvery;
      items.add(
        AdItem(
          'ad-$n',
          n.isEven ? (n % 4 == 0 ? TierId.premium : TierId.plus) : null,
        ),
      );
      slot += 1;
    }
    items.add(PandaItem(panda));
    slot += 1;
  }
  return items;
}
