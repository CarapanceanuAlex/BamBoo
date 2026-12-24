import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/emojis.dart';
import '../logic/gifts.dart';
import '../logic/mood_threads.dart';
import '../logic/time.dart';
import '../models/mood.dart';
import '../state/matches.dart';
import '../state/mood.dart';
import '../state/pandas.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'emoji_text.dart';
import 'gif_image.dart';
import 'gift_card.dart';
import 'like_heart.dart';
import 'photo_image.dart';
import 'pressable.dart';
import 'text_link.dart';

// One comment: avatar, name and time, text and/or a GIF and/or a gift, Reply under it, a heart
// with its count on the right. A reply is indented, smaller and says who it answers.
class CommentRow extends ConsumerWidget {
  const CommentRow({
    super.key,
    required this.comment,
    required this.onLike,
    required this.onOpenProfile,
    this.onReply,
    this.isReply = false,
  });

  final MoodComment comment;
  final VoidCallback onLike;
  // Null hides Reply.
  final VoidCallback? onReply;
  final ValueChanged<String> onOpenProfile;
  final bool isReply;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final author = ref.watch(postCreatorProvider(comment.authorId));
    if (author == null) return const SizedBox.shrink();
    final pandas = ref.watch(pandasProvider);
    final colors = context.colors;
    final metrics = context.metrics;
    final meta = metrics.meta.copyWith(color: colors.muted);
    final name = authorName(comment.authorId, pandas, capital: true);
    final time = timeAgoLabel(comment.createdAt, DateTime.now());
    final replyTo = comment.replyToAuthorId;
    // A blocked panda is not named.
    final blocked = ref.watch(
      matchesProvider.select((m) => m.blockedIds.contains(replyTo)),
    );
    final target = blocked ? null : replyTo;
    return Padding(
      padding: EdgeInsets.only(
        left: isReply ? context.ui(48) : 0,
        top: context.ui(Spacing.s2),
        bottom: context.ui(Spacing.s2),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: context.ui(Spacing.s3),
        children: [
          PandaAvatar(
            name: author.name,
            photos: author.photos,
            size: isReply ? 28 : 36,
          ),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              spacing: context.ui(Spacing.s1),
              children: [
                Semantics(
                  container: true,
                  excludeSemantics: true,
                  label: '$name, $time',
                  child: Wrap(
                    spacing: context.ui(Spacing.s2),
                    crossAxisAlignment: WrapCrossAlignment.end,
                    children: [
                      Text(
                        name,
                        style: metrics.body.copyWith(
                          color: colors.ink,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(time, style: meta),
                    ],
                  ),
                ),
                if (isReply && target != null)
                  Wrap(
                    crossAxisAlignment: WrapCrossAlignment.center,
                    spacing: context.ui(Spacing.s1),
                    children: [
                      Icon(
                        MdiIcons.subdirectoryArrowRight,
                        size: context.ui(14),
                        color: colors.muted,
                      ),
                      Text('replying to', style: meta),
                      if (target == ownId)
                        Text(authorName(target, pandas), style: meta)
                      else
                        TextLink(
                          text: authorName(target, pandas),
                          label: "Open ${authorName(target, pandas)}'s profile",
                          link: true,
                          style: metrics.meta,
                          onTap: () => onOpenProfile(target),
                        ),
                    ],
                  ),
                if (comment.text.isNotEmpty)
                  Semantics(
                    container: true,
                    excludeSemantics: true,
                    label: spokenText(comment.text),
                    child: EmojiText(
                      comment.text,
                      style: metrics.bodyLeading.copyWith(color: colors.ink),
                    ),
                  ),
                if (comment.gift case final gift?)
                  GiftCard(compact: true, gift: gift, text: giftAmount(gift)),
                if (comment.gif case final gif?)
                  Semantics(
                    label: 'GIF',
                    child: GifImage(gif: gif),
                  ),
                if (onReply case final reply?)
                  Pressable(
                    label: 'Reply to ${authorName(comment.authorId, pandas)}',
                    onTap: reply,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(
                        minWidth: minTouchTarget,
                        minHeight: minTouchTarget,
                      ),
                      child: Align(
                        alignment: Alignment.centerLeft,
                        widthFactor: 1,
                        heightFactor: 1,
                        child: Text('Reply', style: meta),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Column(
            children: [
              LikeHeart(
                liked: comment.likedByMe,
                onToggle: onLike,
                subject: 'comment',
                size: 20,
                disabled: comment.local,
              ),
              Text('${comment.likeCount}', style: meta),
            ],
          ),
        ],
      ),
    );
  }
}
