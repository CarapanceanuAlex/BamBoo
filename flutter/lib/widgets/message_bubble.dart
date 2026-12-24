import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/chat_photos.dart';
import '../logic/emojis.dart';
import '../logic/gifts.dart';
import '../models/message.dart';
import '../models/panda.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'decor.dart';
import 'emoji_text.dart';
import 'gif_image.dart';
import 'gift_card.dart';
import 'like_heart.dart';
import 'photo_image.dart';
import 'photo_viewer.dart';
import 'pressable.dart';

class MessageBubble extends StatelessWidget {
  const MessageBubble({
    super.key,
    required this.message,
    required this.width,
    required this.name,
    required this.photos,
    required this.liked,
    required this.onLike,
    required this.onRetry,
    this.showStatus = false,
  });

  final Message message;
  // Of the thread's column; a bubble takes a share of it.
  final double width;
  // The panda's.
  final String name;
  final List<Photo> photos;
  final bool liked;
  final VoidCallback onLike;
  final VoidCallback onRetry;
  // True on your last message: Sent or Read.
  final bool showStatus;

  Widget _textBubble(BuildContext context) {
    final colors = context.colors;
    final mine = message.mine;
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s4),
        vertical: context.ui(10),
      ),
      decoration: BoxDecoration(
        color: mine ? colors.primary : colors.card,
        border: mine ? null : Border.all(color: colors.border),
        borderRadius: BorderRadius.circular(Radii.bubble),
      ),
      child: EmojiText(
        message.text,
        style: context.metrics.body.copyWith(
          height: 21 / 15,
          color: mine ? colors.onPrimary : colors.ink,
        ),
      ),
    );
  }

  Widget _photoBlock(BuildContext context, double max) {
    final width = min(context.ui(240), max);
    final cells = photoGrid(message.photos, width);
    final count = message.photos.length;
    return ClipRRect(
      borderRadius: BorderRadius.circular(Radii.bubble),
      child: SizedBox(
        width: width,
        child: Wrap(
          spacing: 4,
          runSpacing: 4,
          children: [
            for (final (i, photo) in message.photos.indexed)
              Pressable(
                label: 'Photo ${i + 1} of $count. Tap to view',
                onTap: () => showPhotoViewer(context, message.photos, i),
                child: SizedBox.fromSize(
                  size: cells[i],
                  child: ColoredBox(
                    color: context.colors.ink,
                    child: Image(
                      image: chatPhotoImage(photo),
                      fit: BoxFit.cover,
                      gaplessPlayback: true,
                      errorBuilder: (_, _, _) => const SizedBox.expand(),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _content(BuildContext context, double max) {
    final mine = message.mine;
    final caption = message.text.trim().isNotEmpty;
    final align = mine ? CrossAxisAlignment.end : CrossAxisAlignment.start;
    final gap = context.ui(Spacing.s1);
    final who = mine ? 'You sent' : 'Sent you';
    if (message.gift case final gift?) {
      return GiftCard(gift: gift, mine: mine, text: '$who ${giftAmount(gift)}');
    }
    if (message.gif case final gif?) {
      return Semantics(
        container: true,
        excludeSemantics: true,
        label: [
          '$who a GIF${gif.title == null ? '' : ': ${gif.title}'}',
          if (caption) spokenText(message.text),
        ].join('. '),
        child: Column(
          crossAxisAlignment: align,
          spacing: gap,
          children: [
            GifImage(gif: gif),
            if (caption) _textBubble(context),
          ],
        ),
      );
    }
    if (message.photos.isNotEmpty) {
      return Column(
        crossAxisAlignment: align,
        spacing: gap,
        children: [
          _photoBlock(context, max),
          if (caption) _textBubble(context),
        ],
      );
    }
    final parts = splitEmojiTokens(message.text);
    // A lone emoji is shown large, without a bubble.
    if (parts case [final part] when part.emoji) {
      return Image.asset(
        'emojis/${part.value}.png',
        package: assetsPackage,
        width: 72,
        height: 72,
        semanticLabel: '${part.value} emoji',
      );
    }
    return _textBubble(context);
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final meta = context.metrics.meta.copyWith(
      color: colors.muted,
      fontWeight: FontWeight.w400,
    );
    final gap = context.ui(Spacing.s1);

    if (!message.mine) {
      final max = width * 0.7;
      return Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        spacing: context.ui(Spacing.s2),
        children: [
          PandaAvatar(name: name, photos: photos),
          Flexible(
            child: ConstrainedBox(
              constraints: BoxConstraints(maxWidth: max),
              child: _content(context, max),
            ),
          ),
          LikeHeart(liked: liked, onToggle: onLike),
        ],
      );
    }

    final max = width * 0.8;
    final failed = message.status == MessageStatus.failed;
    final content = ConstrainedBox(
      constraints: BoxConstraints(maxWidth: max),
      // A tap on a failed message retries it, also on a photo.
      child: IgnorePointer(ignoring: failed, child: _content(context, max)),
    );
    final Widget below;
    if (failed) {
      below = Column(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          Text(
            'Failed — tap to retry',
            style: context.metrics.meta.copyWith(color: colors.danger),
          ),
          if (message.error case final error?)
            Text(
              error,
              textAlign: TextAlign.right,
              style: meta.copyWith(color: colors.danger),
            ),
        ],
      );
    } else if (message.status == MessageStatus.sending) {
      below = Text('Sending…', style: meta);
    } else if (showStatus) {
      below = Row(
        mainAxisSize: MainAxisSize.min,
        spacing: gap,
        children: [
          Icon(
            message.read ? MdiIcons.checkAll : MdiIcons.check,
            size: 14,
            color: colors.muted,
          ),
          Text(message.read ? 'Read' : 'Sent', style: meta),
        ],
      );
    } else {
      below = const SizedBox.shrink();
    }

    final column = Column(
      crossAxisAlignment: CrossAxisAlignment.end,
      spacing: gap,
      children: [content, below],
    );
    return Align(
      alignment: Alignment.centerRight,
      child: failed
          ? Pressable(
              label: [
                'Message failed to send.',
                ?message.error,
                'Tap to retry',
              ].join(' '),
              onTap: onRetry,
              child: column,
            )
          : column,
    );
  }
}
