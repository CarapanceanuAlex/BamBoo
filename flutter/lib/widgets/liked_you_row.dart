import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/notifications.dart';
import '../logic/tiers.dart';
import '../router.dart';
import '../state/likes.dart';
import '../state/subscription.dart';
import '../state/wallet.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'card.dart';
import 'pressable.dart';

const _avatar = 44.0;

// Who liked you. Free sees placeholders and a count; paid plans, or a playing flute, open the list.
class LikedYouRow extends ConsumerWidget {
  const LikedYouRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final count = ref.watch(likesProvider).received?.count ?? 0;
    if (count == 0) return const SizedBox.shrink();
    final tier = ref.watch(planProvider.select((p) => p.tier));
    final wallet = ref.watch(walletProvider);
    final unlocked = canSeeWhoLiked(
      tier,
      wallet?.likesUnlockedUntil,
      DateTime.now(),
    );
    final flute = !unlocked && (wallet?.flutes ?? 0) > 0;
    final label = '$count ${count == 1 ? 'panda' : 'pandas'} liked you';
    final colors = context.colors;
    final metrics = context.metrics;
    final shown = min(count, 4);
    return Padding(
      padding: EdgeInsets.only(bottom: context.ui(Spacing.s5)),
      child: Pressable(
        label: unlocked
            ? label
            : flute
            ? '$label. Use a flute to see them'
            : '$label. Upgrade to see who',
        borderRadius: BorderRadius.circular(Radii.card),
        onTap: () {
          if (unlocked) {
            context.push(Routes.likes);
          } else if (flute) {
            context.go(Routes.shop);
          } else {
            context.push(Routes.paywallPage(perk: Perk.whoLikedYou));
          }
        },
        child: BambooCard(
          padding: EdgeInsets.all(context.ui(Spacing.s3)),
          child: Row(
            spacing: context.ui(Spacing.s3),
            children: [
              // Placeholders, not photos: Unsplash photos only show with their credit.
              SizedBox(
                width: _avatar + (shown - 1) * (_avatar - 14),
                height: _avatar,
                child: Stack(
                  children: [
                    for (var i = 0; i < shown; i++)
                      Positioned(
                        left: i * (_avatar - 14),
                        child: Container(
                          width: _avatar,
                          height: _avatar,
                          decoration: BoxDecoration(
                            color: colors.ink,
                            shape: BoxShape.circle,
                            border: Border.all(color: colors.card, width: 2),
                          ),
                          child: Icon(
                            unlocked ? MdiIcons.heart : MdiIcons.account,
                            size: 22,
                            color: colors.card,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: metrics.body.copyWith(
                        color: colors.ink,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      unlocked
                          ? 'See who and like back'
                          : flute
                          ? 'Use a flute to see them'
                          : 'Upgrade to see who',
                      style: metrics.caption.copyWith(color: colors.muted),
                    ),
                  ],
                ),
              ),
              Icon(
                unlocked ? MdiIcons.chevronRight : MdiIcons.lock,
                size: context.ui(22),
                color: unlocked ? colors.muted : colors.gold,
              ),
            ],
          ),
        ),
      ),
    );
  }
}
