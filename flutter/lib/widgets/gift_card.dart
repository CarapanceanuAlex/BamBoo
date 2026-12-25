import 'package:flutter/material.dart';

import '../models/message.dart';
import '../theme/theme.dart';
import 'decor.dart';

CurrencyKind giftArt(GiftKind kind) => switch (kind) {
  GiftKind.bamboo => CurrencyKind.bamboo,
  GiftKind.lantern => CurrencyKind.lantern,
  GiftKind.flute => CurrencyKind.flute,
};

// A gift as a card: the item's picture and a line like "You sent 7 bamboo".
class GiftCard extends StatelessWidget {
  const GiftCard({
    super.key,
    required this.gift,
    required this.text,
    this.mine = false,
    this.compact = false,
  });

  final Gift gift;
  final String text;
  // Filled primary.
  final bool mine;
  // A smaller card that hugs its text, under a comment.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(compact ? Spacing.s3 : Spacing.s4),
        vertical: context.ui(compact ? Spacing.s2 : Spacing.s3),
      ),
      decoration: BoxDecoration(
        color: mine ? colors.primary : colors.card,
        border: mine ? null : Border.all(color: colors.border),
        borderRadius: BorderRadius.circular(Radii.bubble),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(compact ? Spacing.s2 : Spacing.s3),
        children: [
          CurrencyIcon(
            kind: giftArt(gift.kind),
            size: context.ui(compact ? 32 : 48),
          ),
          Flexible(
            child: Text(
              text,
              style: (compact ? context.metrics.caption : context.metrics.body)
                  .copyWith(
                    color: mine ? colors.onPrimary : colors.ink,
                    fontWeight: FontWeight.w700,
                  ),
            ),
          ),
        ],
      ),
    );
  }
}
