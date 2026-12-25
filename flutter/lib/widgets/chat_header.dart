import 'package:flutter/material.dart';

import '../models/panda.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'ai_tag.dart';
import 'decor.dart';
import 'photo_image.dart';
import 'screen_header.dart';

class ChatHeader extends StatelessWidget {
  const ChatHeader({
    super.key,
    required this.panda,
    required this.onBack,
    this.onMore,
  });

  final Panda? panda;
  final VoidCallback onBack;
  // Omitted when the chat does not exist.
  final VoidCallback? onMore;

  @override
  Widget build(BuildContext context) {
    final panda = this.panda;
    return Padding(
      padding: EdgeInsets.symmetric(vertical: context.ui(Spacing.s3)),
      child: Row(
        spacing: context.ui(Spacing.s2),
        children: [
          HeaderButton(
            label: 'Back to Matches',
            icon: MdiIcons.arrowLeft,
            onTap: onBack,
          ),
          Expanded(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: context.ui(Spacing.s2),
              children: [
                if (panda != null)
                  PandaAvatar(name: panda.name, photos: panda.photos),
                Flexible(
                  child: Semantics(
                    header: true,
                    child: Text(
                      panda?.name ?? 'Chat',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: context.metrics.heading.copyWith(
                        color: context.colors.ink,
                      ),
                    ),
                  ),
                ),
                TierBadge(tier: panda?.tier, small: true),
                if (panda?.kind == PandaKind.ai) const AiTag(),
              ],
            ),
          ),
          if (onMore case final more?)
            HeaderButton(
              label: 'Chat options',
              icon: MdiIcons.dotsHorizontal,
              onTap: more,
            )
          else
            const SizedBox.square(dimension: minTouchTarget),
        ],
      ),
    );
  }
}
