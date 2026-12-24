import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/tiers.dart';
import '../models/mood.dart';
import '../router.dart';
import '../state/mood.dart';
import '../state/wallet.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'decor.dart';
import 'field_error.dart';
import 'photo_image.dart';
import 'text_link.dart';
import 'video_post.dart';

// Behind a locked page: a blurred, dimmed picture. A locked photo comes without one.
class LockedBackdrop extends StatelessWidget {
  const LockedBackdrop(this.media, {super.key});

  final PostMedia media;

  @override
  Widget build(BuildContext context) {
    final picture = switch (media) {
      PhotoMedia(:final photo) when photo.thumbUrl.isNotEmpty => PhotoImage(
        photo.thumbUrl,
      ),
      VideoMedia(:final video) => VideoThumbnail(video),
      PhotoMedia() => null,
    };
    if (picture == null) return const SizedBox.expand();
    return Opacity(
      opacity: 0.5,
      child: ImageFiltered(
        imageFilter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
        child: picture,
      ),
    );
  }
}

// The card that opens a post the user cannot see yet.
class LockedCard extends ConsumerWidget {
  const LockedCard({super.key, required this.post});

  final MoodPost post;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = context.colors;
    final metrics = context.metrics;
    final busy = ref.watch(
      moodProvider.select((m) => m.unlocking.contains(post.id)),
    );
    final error = ref.watch(
      moodProvider.select((m) => m.unlockErrors[post.id]),
    );
    final coins = ref.watch(walletProvider.select((w) => w?.coins ?? 0));
    final tier = post.requiredTier;
    final price = post.coinPrice;
    return Container(
      padding: EdgeInsets.all(context.ui(Spacing.s4)),
      decoration: BoxDecoration(
        color: colors.cardOverlay,
        border: Border.all(color: colors.primary, width: 2),
        borderRadius: BorderRadius.circular(Radii.card),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s2),
        children: [
          Icon(MdiIcons.lock, size: context.ui(28), color: colors.primary),
          Text(
            'Members only',
            textAlign: TextAlign.center,
            style: metrics.body.copyWith(
              color: colors.ink,
              fontWeight: FontWeight.w800,
            ),
          ),
          if (tier != null)
            Button(
              variant: tier == TierId.premium
                  ? ButtonVariant.gold
                  : ButtonVariant.primary,
              icon: MdiIcons.starFourPoints,
              label: tier.label,
              semanticLabel: 'Get ${tier.label} to unlock',
              small: true,
              onPressed: () => context.push(Routes.paywallPage(plan: tier)),
            ),
          if (tier != null && price != null)
            Text('or', style: metrics.caption.copyWith(color: colors.muted)),
          if (price != null)
            Button(
              variant: ButtonVariant.secondary,
              label: '$price coins',
              semanticLabel: 'Unlock with $price coins',
              leading: CurrencyIcon(
                kind: CurrencyKind.coin,
                size: context.ui(20),
              ),
              loading: busy,
              small: true,
              onPressed: () => ref.read(moodProvider.notifier).unlock(post.id),
            ),
          if (error != null) FieldError(error),
          if (error != null && price != null && coins < price)
            TextLink(
              text: 'Get coins in the Shop',
              link: true,
              style: metrics.caption.copyWith(
                fontWeight: FontWeight.w700,
                decoration: TextDecoration.underline,
              ),
              onTap: () => context.go(Routes.shop),
            ),
        ],
      ),
    );
  }
}
