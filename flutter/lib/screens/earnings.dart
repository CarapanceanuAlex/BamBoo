import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../models/mood.dart';
import '../router.dart';
import '../state/earnings.dart';
import '../theme/theme.dart';
import '../widgets/card.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/photo_image.dart';
import '../widgets/settings_page.dart';

// What my coin-priced posts earned; `highlight` marks one row.
class EarningsScreen extends ConsumerWidget {
  const EarningsScreen({super.key, this.highlight});

  final String? highlight;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final (:value, :failed) = ref.watch(earningsProvider);
    final colors = context.colors;
    final metrics = context.metrics;
    final muted = metrics.caption.copyWith(color: colors.muted);
    return SettingsPage(
      title: 'Creator earnings',
      status: failed
          ? PageStatus.error
          : value == null
          ? PageStatus.loading
          : PageStatus.ready,
      onRetry: ref.read(earningsProvider.notifier).reload,
      children: [
        if (value != null) ...[
          BambooCard(
            padding: EdgeInsets.all(context.ui(Spacing.s4)),
            child: Column(
              spacing: context.ui(Spacing.s1),
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  spacing: context.ui(Spacing.s2),
                  children: [
                    CurrencyIcon(kind: CurrencyKind.coin, size: context.ui(32)),
                    Flexible(
                      child: Text(
                        '${value.totalCoins} coins',
                        style: metrics.title.copyWith(color: colors.ink),
                      ),
                    ),
                  ],
                ),
                Text(
                  'You keep ${value.sharePercent}% of every unlock.',
                  textAlign: TextAlign.center,
                  style: metrics.body.copyWith(color: colors.muted),
                ),
              ],
            ),
          ),
          if (value.posts.isEmpty)
            EmptyState(
              emoji: 'pleading',
              title: 'No paywalled posts yet',
              message:
                  'Put a coin price on a post and its unlocks show up here.',
              action: (
                label: 'New post',
                onPressed: () => context.push(Routes.newPost),
              ),
            )
          else
            for (final post in value.posts)
              _Row(post: post, selected: post.postId == highlight),
          Text('Plan-only posts earn no coins.', style: muted),
        ],
      ],
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.post, required this.selected});

  final EarningsPost post;
  final bool selected;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    final strong = metrics.body.copyWith(
      color: colors.ink,
      fontWeight: FontWeight.w700,
    );
    final unlocks = post.unlocks == 1 ? 'unlock' : 'unlocks';
    return Semantics(
      container: true,
      selected: selected,
      child: Container(
        padding: EdgeInsets.all(context.ui(Spacing.s3)),
        decoration: BoxDecoration(
          color: colors.card,
          border: Border.all(
            color: selected ? colors.primary : colors.border,
            width: 2,
          ),
          borderRadius: BorderRadius.circular(Radii.card),
        ),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            if (post.photoUrl case final url?)
              ClipRRect(
                borderRadius: BorderRadius.circular(Radii.md),
                child: SizedBox.square(
                  dimension: context.ui(56),
                  child: PhotoImage(
                    url,
                    cacheWidth:
                        (context.ui(56) *
                                MediaQuery.devicePixelRatioOf(context))
                            .round(),
                  ),
                ),
              ),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    post.caption.isEmpty ? 'Photo post' : post.caption,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: strong,
                  ),
                  Text(
                    '${post.coinPrice} coins · ${post.unlocks} $unlocks',
                    style: metrics.caption.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
            Semantics(
              container: true,
              excludeSemantics: true,
              label: 'Earned ${post.coins} coins',
              child: Row(
                mainAxisSize: MainAxisSize.min,
                spacing: context.ui(Spacing.s1),
                children: [
                  CurrencyIcon(kind: CurrencyKind.coin, size: context.ui(18)),
                  Text(
                    '${post.coins}',
                    style: strong.copyWith(fontWeight: FontWeight.w800),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
