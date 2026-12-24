import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/tiers.dart';
import '../models/photo.dart';
import '../state/wallet.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'card.dart';
import 'card_fill.dart';
import 'decor.dart';
import 'photo_image.dart';

// A blurred stock photo for the plan ad, the first one in expo/src/data/photos.json.
const _adPhoto = Photo(
  id: 's-fD5Tpew2k',
  url: 'https://images.unsplash.com/photo-1527118732049-c88155f2107c?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3wxMTUyNzk2fDB8MXxzZWFyY2h8MXx8Z2lhbnQlMjBwYW5kYXxlbnwxfDF8fHwxNzk2MzcxMzIyfDA&ixlib=rb-4.1.0&q=80&w=1080',
  thumbUrl: '',
  alt: 'panda eating bamboo',
  author: 'Jay Wennington',
);

// A deck card that is an ad (Free plan only). Swiping it away dismisses it; only its button is tappable.
class AdCard extends ConsumerWidget {
  const AdCard({super.key, required this.planTier, required this.onShop});

  // Null for a Shop ad.
  final TierId? planTier;
  final VoidCallback onShop;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = context.colors;
    final metrics = context.metrics;
    final canClaim = ref.watch(
      walletStoreProvider.select((w) => w.value?.canClaim ?? false),
    );
    final tier = planTier;
    final tag = Align(
      alignment: Alignment.centerLeft,
      child: Container(
        padding: EdgeInsets.symmetric(horizontal: context.ui(Spacing.s1)),
        decoration: BoxDecoration(
          color: colors.card,
          border: Border.all(color: colors.muted),
          borderRadius: BorderRadius.circular(Radii.seal),
        ),
        child: Text('Ad', style: metrics.micro.copyWith(color: colors.muted)),
      ),
    );
    Widget heading(String text) => Semantics(
      header: true,
      child: Text(text, style: metrics.heading.copyWith(color: colors.ink)),
    );

    return BambooCard(
      padding: EdgeInsets.all(context.ui(Spacing.s4)),
      child: CardFill(
        spacing: context.ui(Spacing.s3),
        children: [
          if (tier == null) ...[
            tag,
            Expanded(
              child: SizedBox(
                height: 100,
                child: Image.asset(
                  'promotion.png',
                  package: assetsPackage,
                  fit: BoxFit.contain,
                  excludeFromSemantics: true,
                ),
              ),
            ),
            heading(
              canClaim
                  ? "Don't forget your free bamboo today!"
                  : 'Running low? Grab a bamboo pack in the Shop.',
            ),
            Button(
              label: canClaim ? 'Claim in the Shop' : 'Visit the Shop',
              onPressed: onShop,
            ),
          ] else ...[
            Expanded(
              child: SizedBox(
                height: 100,
                child: Container(
                  clipBehavior: Clip.antiAlias,
                  decoration: BoxDecoration(
                    color: colors.ink,
                    borderRadius: BorderRadius.circular(Radii.md),
                  ),
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      ImageFiltered(
                        imageFilter: ImageFilter.blur(sigmaX: 12, sigmaY: 12),
                        child: PhotoImage(_adPhoto.url),
                      ),
                      Positioned(top: 8, left: 8, child: tag),
                    ],
                  ),
                ),
              ),
            ),
            const PhotoCredit(_adPhoto),
            heading('You could find love on your next swipe'),
            Row(
              spacing: context.ui(Spacing.s2),
              children: [
                TierBadge(tier: tier),
                Flexible(
                  child: Text(
                    '${tier.label} for just ${formatPrice(tier)}',
                    style: metrics.bodyLeading.copyWith(color: colors.ink),
                  ),
                ),
              ],
            ),
            Button(
              variant: ButtonVariant.gold,
              label: 'See plans in the Shop',
              onPressed: onShop,
            ),
          ],
        ],
      ),
    );
  }
}
