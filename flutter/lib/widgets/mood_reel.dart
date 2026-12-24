import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/emojis.dart';
import '../logic/mood.dart';
import '../logic/time.dart';
import '../logic/video.dart';
import '../models/mood.dart';
import '../router.dart';
import '../state/mood.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'comments_sheet.dart';
import 'decor.dart';
import 'emoji_text.dart';
import 'field_error.dart';
import 'like_heart.dart';
import 'locked_post.dart';
import 'own_post_menu.dart';
import 'passing_scroll.dart';
import 'photo_image.dart';
import 'post_photo.dart';
import 'pressable.dart';
import 'rail_pill.dart';
import 'share_button.dart';
import 'video_post.dart';

// The rail's height with its usual gaps, at the default size.
const _roomyRail = 400.0;

// One full-page post: media filling the page, the creator's buttons on the right, name and
// caption at the bottom left.
class MoodReel extends ConsumerStatefulWidget {
  const MoodReel({super.key, required this.post, required this.topInset});

  final MoodPost post;
  // Where the feed's top bar ends.
  final double topInset;

  @override
  ConsumerState<MoodReel> createState() => _MoodReelState();
}

class _MoodReelState extends ConsumerState<MoodReel>
    with SingleTickerProviderStateMixin {
  // The big heart after a double tap: pop, hold, fade.
  late final _pop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 900),
  );
  bool _expanded = false;
  bool _copyFailed = false;

  MoodPost get _post => widget.post;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Switched on mid-pop.
    if (reduceMotion(context)) _pop.reset();
  }

  @override
  void dispose() {
    _pop.dispose();
    super.dispose();
  }

  void _like() => ref.read(moodProvider.notifier).toggleLike(_post.id);

  // Likes, never unlikes.
  void _doubleTap() {
    if (!_post.likedByMe) _like();
    if (!reduceMotion(context)) _pop.forward(from: 0);
  }

  Widget _media() => switch (_post.media) {
    final media when _post.locked => LockedBackdrop(media),
    // The Like button is the accessible way; this is only a shortcut.
    PhotoMedia(:final photo) => GestureDetector(
      behavior: HitTestBehavior.opaque,
      onDoubleTap: _doubleTap,
      excludeFromSemantics: true,
      child: PostPhoto(url: photo.url, label: photo.alt),
    ),
    VideoMedia(:final video) => VideoPost(video: video, title: _post.caption),
  };

  Widget _heartPop(BuildContext context) => IgnorePointer(
    child: ExcludeSemantics(
      child: AnimatedBuilder(
        animation: _pop,
        builder: (context, _) {
          if (!_pop.isAnimating) return const SizedBox.shrink();
          final t = _pop.value;
          final grow = Curves.elasticOut.transform((t / 0.4).clamp(0, 1));
          return Center(
            child: Opacity(
              opacity: ((1 - t) / 0.28).clamp(0, 1),
              child: Transform.scale(
                scale: grow * 1.1,
                child: Icon(
                  MdiIcons.heart,
                  size: context.ui(120),
                  color: context.colors.lucky,
                ),
              ),
            ),
          );
        },
      ),
    ),
  );

  Widget _caption(BuildContext context, PostCreator creator, double height) {
    final colors = context.colors;
    final metrics = context.metrics;
    final meta = metrics.meta.copyWith(color: colors.muted);
    final likeFailed = ref.watch(
      moodProvider.select((m) => m.likeFailed.contains(_post.id)),
    );
    final paywall = creator.mine
        ? paywallLabel(
            coinPrice: _post.coinPrice,
            requiredTier: _post.requiredTier,
          )
        : null;
    final caption = EmojiText(
      _post.caption,
      maxLines: _expanded ? null : 2,
      style: metrics.bodyLeading.copyWith(color: colors.ink),
    );
    return Container(
      width: double.infinity,
      padding: EdgeInsets.all(context.ui(Spacing.s3)),
      decoration: BoxDecoration(
        color: colors.cardOverlay,
        borderRadius: BorderRadius.circular(Radii.card),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: context.ui(Spacing.s1),
        children: [
          Row(
            spacing: context.ui(Spacing.s1),
            children: [
              Flexible(
                child: Text(
                  creator.mine ? 'You' : creator.name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: metrics.body.copyWith(
                    color: colors.ink,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              if (!creator.mine) ...[
                Icon(
                  MdiIcons.checkDecagram,
                  size: context.ui(16),
                  color: colors.primary,
                  semanticLabel: 'Verified',
                ),
                Flexible(child: Text('creator', maxLines: 1, style: meta)),
              ],
            ],
          ),
          if (_post.caption.isNotEmpty)
            Pressable(
              label:
                  '${spokenText(_post.caption)}. '
                  '${_expanded ? 'Show less' : 'Show the full caption'}',
              onTap: () => setState(() => _expanded = !_expanded),
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minHeight: minTouchTarget,
                  maxHeight: _expanded ? height * 0.4 : double.infinity,
                ),
                child: _expanded
                    ? SingleChildScrollView(child: caption)
                    : caption,
              ),
            ),
          Text(timeAgoLabel(_post.postedAt, DateTime.now()), style: meta),
          if (paywall != null)
            Row(
              spacing: context.ui(Spacing.s1),
              children: [
                Icon(
                  MdiIcons.lockOutline,
                  size: context.ui(14),
                  color: colors.muted,
                ),
                Flexible(child: Text(paywall, style: meta)),
              ],
            ),
          if (!_post.locked)
            switch (_post.media) {
              PhotoMedia(:final photo) => PhotoCredit(photo, links: true),
              VideoMedia(:final video) => Text(videoCredit(video), style: meta),
            },
          if (likeFailed) const FieldError('Could not save your like.'),
          if (_copyFailed) const FieldError('Could not copy the text.'),
        ],
      ),
    );
  }

  // `tight` closes the gaps on a short page, so every button keeps its full size.
  Widget _rail(
    BuildContext context,
    PostCreator creator, {
    required bool tight,
  }) {
    final colors = context.colors;
    final count = context.metrics.meta.copyWith(color: colors.ink);
    final pill = BorderRadius.circular(Radii.pill);
    return Column(
      mainAxisSize: MainAxisSize.min,
      spacing: context.ui(tight ? Spacing.s1 : Spacing.s3),
      children: [
        Pressable(
          label: creator.mine
              ? 'Open your account'
              : "Open ${creator.name}'s profile",
          borderRadius: pill,
          onTap: () => creator.mine
              ? context.go(Routes.account)
              : context.push(Routes.profilePage(_post.pandaId)),
          // 48 is under the touch target at the small size.
          child: ConstrainedBox(
            constraints: const BoxConstraints(
              minWidth: minTouchTarget,
              minHeight: minTouchTarget,
            ),
            child: Center(
              widthFactor: 1,
              heightFactor: 1,
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  PandaAvatar(
                    name: creator.name,
                    photos: creator.photos,
                    size: 48,
                  ),
                  Positioned(
                    right: -context.ui(Spacing.s1),
                    bottom: -context.ui(Spacing.s1),
                    child: TierBadge(tier: creator.tier, small: true),
                  ),
                ],
              ),
            ),
          ),
        ),
        RailPill(
          tight: tight,
          children: [
            LikeHeart(
              liked: _post.likedByMe,
              onToggle: _like,
              subject: 'post',
              disabled: _post.locked,
              size: 28,
            ),
            Text('${_post.likeCount}', style: count),
          ],
        ),
        Opacity(
          opacity: _post.locked ? 0.4 : 1,
          child: Pressable(
            label: 'Comments, ${_post.commentCount}',
            borderRadius: pill,
            onTap: _post.locked
                ? null
                : () => showCommentsSheet(context, _post.id),
            child: RailPill(
              tight: tight,
              children: [
                Icon(
                  MdiIcons.commentOutline,
                  size: context.ui(26),
                  color: colors.ink,
                ),
                Text('${_post.commentCount}', style: count),
              ],
            ),
          ),
        ),
        if (creator.mine)
          Pressable(
            label: 'Post options',
            borderRadius: pill,
            onTap: () => showOwnPostMenu(context, _post.id),
            child: RailPill(
              tight: tight,
              children: [
                Icon(
                  MdiIcons.dotsHorizontal,
                  size: context.ui(24),
                  color: colors.ink,
                ),
              ],
            ),
          ),
        ShareButton(
          tight: tight,
          name: creator.name,
          onFailed: (failed) => setState(() => _copyFailed = failed),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final creator = ref.watch(postCreatorProvider(_post.pandaId));
    if (creator == null) return const SizedBox.shrink();
    return ClipRect(
      child: ColoredBox(
        color: context.colors.shadowDeep,
        child: LayoutBuilder(
          builder: (context, page) => Stack(
            fit: StackFit.expand,
            children: [
              _media(),
              if (!_post.locked && _post.media is PhotoMedia)
                _heartPop(context),
              Positioned(
                left: context.ui(Spacing.s4),
                right: context.ui(Spacing.s4),
                top: widget.topInset,
                bottom: context.ui(Spacing.s3),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: context.ui(Spacing.s3),
                  children: [
                    Expanded(child: _left(context, creator, page.maxHeight)),
                    Align(
                      alignment: Alignment.bottomRight,
                      widthFactor: 1,
                      child: ConstrainedBox(
                        constraints: BoxConstraints(
                          maxWidth: page.maxWidth / 3,
                        ),
                        // Scrolls rather than run into the top bar on a page shorter still.
                        child: SingleChildScrollView(
                          child: _rail(
                            context,
                            creator,
                            tight:
                                page.maxHeight - widget.topInset <
                                context.ui(_roomyRail),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  // The caption at the bottom; on a locked page the unlock card takes the room above it.
  Widget _left(BuildContext context, PostCreator creator, double height) {
    final caption = SingleChildScrollView(
      child: _caption(context, creator, height),
    );
    if (!_post.locked) {
      return Align(alignment: Alignment.bottomLeft, child: caption);
    }
    return Column(
      spacing: context.ui(Spacing.s2),
      children: [
        Expanded(
          child: Center(
            child: PassingScroll(child: LockedCard(post: _post)),
          ),
        ),
        ConstrainedBox(
          constraints: BoxConstraints(maxHeight: height * 0.25),
          child: caption,
        ),
      ],
    );
  }
}
