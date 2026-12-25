import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/emojis.dart';
import '../models/match.dart';
import '../router.dart';
import '../state/pandas.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'card.dart';
import 'decor.dart';
import 'emoji_text.dart';
import 'photo_image.dart';
import 'pressable.dart';

class MatchRow extends ConsumerWidget {
  const MatchRow({super.key, required this.match});

  final Match match;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final panda = ref.watch(pandasProvider.select((all) => all[match.pandaId]));
    final name = panda?.name ?? 'Unknown panda';
    final colors = context.colors;
    final metrics = context.metrics;
    final unread = match.unreadCount;
    final preview = match.lastMessage ?? 'Say hello!';
    return Pressable(
      // The whole row is one control, so the label says what it shows.
      label: [
        'Chat with $name',
        if (unread > 0) '$unread unread',
        if (match.superLike) 'Super-liked',
        spokenText(preview),
      ].join(', '),
      borderRadius: BorderRadius.circular(Radii.card),
      // Pushed, so back returns to Matches.
      onTap: () => context.push(Routes.chat(match.id)),
      child: BambooCard(
        padding: EdgeInsets.all(context.ui(Spacing.s3)),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            PandaAvatar(name: name, photos: panda?.photos ?? const []),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    spacing: context.ui(Spacing.s1),
                    children: [
                      Flexible(
                        child: Text(
                          name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: metrics.button.copyWith(
                            color: colors.ink,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      TierBadge(tier: panda?.tier, small: true),
                      if (match.superLike)
                        Icon(MdiIcons.star, size: 16, color: colors.accent),
                    ],
                  ),
                  EmojiText(
                    preview,
                    maxLines: 1,
                    style: metrics.caption.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
            if (unread > 0)
              Container(
                constraints: const BoxConstraints(minWidth: 22),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: colors.primary,
                  borderRadius: BorderRadius.circular(Radii.pill),
                ),
                child: Text(
                  '$unread',
                  textAlign: TextAlign.center,
                  style: metrics.meta.copyWith(color: colors.onPrimary),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
