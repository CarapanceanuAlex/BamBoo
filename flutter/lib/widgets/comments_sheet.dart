import 'dart:math';
import 'dart:ui' show lerpDouble;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/mood_threads.dart';
import '../logic/sheet_growth.dart';
import '../models/mood.dart';
import '../router.dart';
import '../state/mood.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'comment_composer.dart';
import 'comment_row.dart';
import 'emoji_text.dart';
import 'empty_state.dart';
import 'error_state.dart';
import 'field_error.dart';
import 'loading_state.dart';
import 'photo_image.dart';
import 'pressable.dart';

const _slide = Duration(milliseconds: 260);
const _fade = Duration(milliseconds: 150);

// The comments of a post as a bottom sheet over the reel: it opens at 62% of the screen, grows to
// 92% as the list is scrolled or its top dragged up, and closes by the dimmed area, the X, Back or
// a drag down on its top.
Future<void> showCommentsSheet(BuildContext context, String postId) =>
    showGeneralDialog<void>(
      context: context,
      barrierColor: Colors.transparent,
      transitionDuration: reduceMotion(context) ? _fade : _slide,
      pageBuilder: (_, animation, _) =>
          _CommentsSheet(postId: postId, animation: animation),
    );

class _CommentsSheet extends ConsumerStatefulWidget {
  const _CommentsSheet({required this.postId, required this.animation});

  final String postId;
  // 0 hidden, 1 open.
  final Animation<double> animation;

  @override
  ConsumerState<_CommentsSheet> createState() => _CommentsSheetState();
}

class _CommentsSheetState extends ConsumerState<_CommentsSheet>
    with SingleTickerProviderStateMixin {
  // Growth past the base height, and the pull below it.
  final _extra = ValueNotifier<double>(0);
  final _pull = ValueNotifier<double>(0);
  late final _settling = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 180),
  )..addListener(_step);
  late final _list = _GrowingScroll(grow: _grow, expand: _expand);
  final _composer = GlobalKey<CommentComposerState>();
  // Top-level comments whose replies are open.
  final _expanded = <String>{};
  ({double extra, double pull}) _from = (extra: 0, pull: 0);
  double _to = 0;
  double _base = 0;
  double _max = 0;
  double _dragStart = 0;
  double _dragged = 0;
  bool _keyboard = false;
  bool _closing = false;

  @override
  void initState() {
    super.initState();
    // A store must not change while the tree is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) => _loadComments());
  }

  @override
  void dispose() {
    _settling.dispose();
    _list.dispose();
    _extra.dispose();
    _pull.dispose();
    super.dispose();
  }

  void _loadComments() {
    if (mounted) ref.read(moodProvider.notifier).loadComments(widget.postId);
  }

  void _close() {
    if (_closing) return;
    _closing = true;
    Navigator.of(context).pop();
  }

  // Gone at once, so the screen being opened is not covered.
  void _leave() {
    _closing = true;
    Navigator.of(context).removeRoute(ModalRoute.of(context)!);
  }

  // Takes what it can of a scroll and answers what is left for the list.
  double _grow(double delta) {
    // The keyboard caps the sheet's height.
    if (_keyboard) return delta;
    _settling.stop();
    final grown = growOnScroll(_extra.value, delta, _max);
    _extra.value = grown.extra;
    return grown.leftover;
  }

  // A flick on the list finishes the growth.
  void _expand() {
    if (!_keyboard && _extra.value < _max) _settle(_max);
  }

  void _settle(double extra) {
    if (reduceMotion(context)) {
      _extra.value = extra;
      _pull.value = 0;
      return;
    }
    _from = (extra: _extra.value, pull: _pull.value);
    _to = extra;
    _settling.forward(from: 0);
  }

  void _step() {
    final t = Curves.easeOutCubic.transform(_settling.value);
    _extra.value = lerpDouble(_from.extra, _to, t)!;
    _pull.value = lerpDouble(_from.pull, 0, t)!;
  }

  void _dragStarted(DragStartDetails details) {
    _settling.stop();
    _dragStart = _extra.value;
    _dragged = 0;
  }

  void _drag(DragUpdateDetails details) {
    _dragged += details.delta.dy;
    final next = followDrag(_dragStart, _dragged, _max);
    _extra.value = next.extra;
    _pull.value = next.pull;
  }

  void _dragEnded(DragEndDetails details) {
    final end = settleDrag(
      startExtra: _dragStart,
      translationY: _dragged,
      velocityY: details.velocity.pixelsPerSecond.dy,
      base: _base,
      maxExtra: _max,
    );
    switch (end) {
      case SettleClose():
        _close();
      case SettleSnap(:final extra):
        _settle(extra);
    }
  }

  void _openProfile(String pandaId) {
    final router = GoRouter.of(context);
    _leave();
    router.push(Routes.profilePage(pandaId));
  }

  Widget _header(BuildContext context) => GestureDetector(
    behavior: HitTestBehavior.opaque,
    onVerticalDragStart: _dragStarted,
    onVerticalDragUpdate: _drag,
    onVerticalDragEnd: _dragEnded,
    child: Column(
      children: [
        ExcludeSemantics(
          child: Container(
            width: 40,
            height: 4,
            margin: EdgeInsets.only(top: context.ui(Spacing.s2)),
            decoration: BoxDecoration(
              color: context.colors.borderStrong,
              borderRadius: BorderRadius.circular(Radii.pill),
            ),
          ),
        ),
        Padding(
          // The close button's own edge eats into the gutter.
          padding: EdgeInsets.only(
            left: Spacing.gutter,
            right: Spacing.gutter - context.ui(Spacing.s2),
          ),
          child: Row(
            children: [
              Expanded(
                child: Semantics(
                  header: true,
                  child: Text(
                    'Comments',
                    style: context.metrics.heading.copyWith(
                      color: context.colors.ink,
                    ),
                  ),
                ),
              ),
              Pressable(
                label: 'Close comments',
                onTap: _close,
                child: SizedBox.square(
                  dimension: minTouchTarget,
                  child: Icon(
                    MdiIcons.close,
                    size: context.ui(26),
                    color: context.colors.primary,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );

  // The caption comes first, like on Instagram.
  Widget _caption(BuildContext context, MoodPost post, PostCreator creator) =>
      Container(
        margin: EdgeInsets.only(bottom: context.ui(Spacing.s1)),
        padding: EdgeInsets.symmetric(vertical: context.ui(Spacing.s3)),
        decoration: BoxDecoration(
          border: Border(bottom: BorderSide(color: context.colors.border)),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: context.ui(Spacing.s3),
          children: [
            PandaAvatar(name: creator.name, photos: creator.photos),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    creator.name,
                    style: context.metrics.body.copyWith(
                      color: context.colors.ink,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  EmojiText(
                    post.caption,
                    style: context.metrics.bodyLeading.copyWith(
                      color: context.colors.ink,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      );

  Widget _thread(BuildContext context, MoodPost post, PostCreator creator) {
    final thread = ref.watch(moodCommentsProvider(widget.postId));
    final store = ref.read(moodProvider.notifier);
    final rows = threadRows(buildThreads(thread.list), _expanded);
    final error = thread.loadError;
    return ListView(
      controller: _list,
      physics: const AlwaysScrollableScrollPhysics(
        parent: ClampingScrollPhysics(),
      ),
      padding: EdgeInsets.only(
        left: Spacing.gutter,
        right: Spacing.gutter,
        bottom: context.ui(Spacing.s4),
      ),
      children: [
        _caption(context, post, creator),
        if (error.isNotEmpty)
          ErrorState(message: error, onRetry: _loadComments)
        else if (!thread.loaded && rows.isEmpty)
          const LoadingState()
        else if (rows.isEmpty)
          const EmptyState(
            emoji: 'slight_smile',
            title: 'No comments yet',
            message: 'Be the first to say something.',
          ),
        for (final row in rows)
          switch (row) {
            ToggleThreadRow() => Align(
              key: ValueKey('replies-${row.parentId}'),
              alignment: Alignment.centerLeft,
              child: Padding(
                padding: EdgeInsets.only(left: context.ui(48)),
                child: Semantics(
                  expanded: row.open,
                  child: Pressable(
                    label: toggleLabel(row.count, row.open),
                    onTap: () => setState(() {
                      if (!_expanded.remove(row.parentId)) {
                        _expanded.add(row.parentId);
                      }
                    }),
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(
                        minHeight: minTouchTarget,
                      ),
                      child: Align(
                        widthFactor: 1,
                        heightFactor: 1,
                        child: Text(
                          toggleLabel(row.count, row.open),
                          style: context.metrics.caption.copyWith(
                            color: context.colors.muted,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            CommentThreadRow(:final comment, :final reply) => CommentRow(
              key: ValueKey(comment.id),
              comment: comment,
              isReply: reply,
              onLike: () => store.toggleCommentLike(widget.postId, comment.id),
              // Not on a comment still being sent, or when commenting is closed.
              onReply: post.locked || comment.local
                  ? null
                  : () => _composer.currentState?.startReply(comment),
              onOpenProfile: _openProfile,
            ),
          },
      ],
    );
  }

  Widget _content(BuildContext context, {required double bottomInset}) {
    final post = ref.watch(
      moodPostsProvider.select(
        (posts) => posts.where((p) => p.id == widget.postId).firstOrNull,
      ),
    );
    final creator = post == null
        ? null
        : ref.watch(postCreatorProvider(post.pandaId));
    if (post == null || creator == null) {
      final status = ref.watch(moodProvider.select((m) => m.status));
      return SingleChildScrollView(
        child: switch (status) {
          MoodStatus.loading => const LoadingState(),
          MoodStatus.error => const ErrorState(
            message: 'This post could not be loaded.',
          ),
          MoodStatus.ready => EmptyState(
            emoji: 'confused',
            title: 'Post not found',
            message: 'It may have been removed.',
            action: (label: 'Close', onPressed: _close),
          ),
        },
      );
    }
    final likeError = ref.watch(
      moodCommentsProvider(widget.postId).select((t) => t.likeError),
    );
    return LayoutBuilder(
      builder: (context, constraints) => Column(
        children: [
          Expanded(child: _thread(context, post, creator)),
          if (likeError.isNotEmpty) FieldError(likeError),
          if (post.locked)
            Padding(
              padding: EdgeInsets.fromLTRB(
                Spacing.gutter,
                context.ui(Spacing.s2),
                Spacing.gutter,
                context.ui(Spacing.s4) + bottomInset,
              ),
              child: Text(
                'Unlock this post to comment.',
                textAlign: TextAlign.center,
                style: context.metrics.caption.copyWith(
                  color: context.colors.muted,
                ),
              ),
            )
          else
            ConstrainedBox(
              constraints: BoxConstraints(maxHeight: constraints.maxHeight),
              child: CommentComposer(
                key: _composer,
                postId: widget.postId,
                sheetHeight: _base,
                bottomInset: bottomInset,
                onLeave: _leave,
                // Your own reply opens its thread so you see it.
                onReplySent: (parentId) =>
                    setState(() => _expanded.add(parentId)),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final media = MediaQuery.of(context);
    final screen = media.size.height;
    final keyboard = media.viewInsets.bottom;
    final top = media.padding.top;
    _keyboard = keyboard > 0;
    _base = (screen * sheetRatio).roundToDouble();
    _max = expandedHeight(screen, top, _base) - _base;
    // With the keyboard up the sheet shrinks with the room, so its top stays on screen.
    final room = screen - keyboard - top;
    final reduced = reduceMotion(context);
    final content = Material(
      type: MaterialType.transparency,
      child: Column(
        children: [
          _header(context),
          Expanded(
            child: _content(
              context,
              bottomInset: keyboard > 0 ? 0 : media.padding.bottom,
            ),
          ),
        ],
      ),
    );
    return AnimatedBuilder(
      animation: Listenable.merge([widget.animation, _extra, _pull]),
      child: Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: colors.background,
          borderRadius: const BorderRadius.vertical(
            top: Radius.circular(Radii.bubble),
          ),
        ),
        foregroundDecoration: _TopBorder(colors.primary),
        child: content,
      ),
      builder: (context, sheet) {
        final shown = Curves.easeOutCubic.transform(widget.animation.value);
        final height = min(_base + _extra.value, room);
        return Stack(
          children: [
            Positioned.fill(
              child: Semantics(
                button: true,
                label: 'Close comments',
                child: GestureDetector(
                  onTap: _close,
                  child: ColoredBox(
                    color: colors.shadowDeep.withValues(alpha: shown * 0.5),
                  ),
                ),
              ),
            ),
            Positioned(
              left: 0,
              right: 0,
              bottom: keyboard,
              height: height,
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: appMaxWidth),
                  child: Opacity(
                    opacity: reduced ? shown : 1,
                    child: Transform.translate(
                      offset: Offset(
                        0,
                        _pull.value + (reduced ? 0 : (1 - shown) * height),
                      ),
                      child: SizedBox.expand(child: sheet),
                    ),
                  ),
                ),
              ),
            ),
          ],
        );
      },
    );
  }
}

// The sheet's edge: top and sides, following the rounded corners.
class _TopBorder extends Decoration {
  const _TopBorder(this.color);

  final Color color;

  @override
  BoxPainter createBoxPainter([VoidCallback? onChanged]) =>
      _TopBorderPainter(color);
}

class _TopBorderPainter extends BoxPainter {
  _TopBorderPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Offset offset, ImageConfiguration configuration) {
    final size = configuration.size!;
    // Half the stroke inside the sheet's corner.
    const corner = Radii.bubble;
    const radius = Radius.circular(corner - 1);
    final path = Path()
      ..moveTo(offset.dx + 1, offset.dy + size.height)
      ..lineTo(offset.dx + 1, offset.dy + corner)
      ..arcToPoint(offset + const Offset(corner, 1), radius: radius)
      ..lineTo(offset.dx + size.width - corner, offset.dy + 1)
      ..arcToPoint(offset + Offset(size.width - 1, corner), radius: radius)
      ..lineTo(offset.dx + size.width - 1, offset.dy + size.height);
    canvas.drawPath(
      path,
      Paint()
        ..color = color
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2,
    );
  }
}

// The list's scroll goes to the sheet first: it grows until expanded, and the list only moves for
// what is left over.
class _GrowingScroll extends ScrollController {
  _GrowingScroll({required this.grow, required this.expand});

  final double Function(double delta) grow;
  final VoidCallback expand;

  @override
  ScrollPosition createScrollPosition(
    ScrollPhysics physics,
    ScrollContext context,
    ScrollPosition? oldPosition,
  ) => _GrowingPosition(
    grow: grow,
    expand: expand,
    physics: physics,
    context: context,
    oldPosition: oldPosition,
  );
}

class _GrowingPosition extends ScrollPositionWithSingleContext {
  _GrowingPosition({
    required this.grow,
    required this.expand,
    required super.physics,
    required super.context,
    super.oldPosition,
  });

  final double Function(double delta) grow;
  final VoidCallback expand;

  // A finger moving up (negative) scrolls towards the end.
  @override
  void applyUserOffset(double delta) {
    final left = delta < 0 ? -grow(-delta) : delta;
    if (left != 0) super.applyUserOffset(left);
  }

  @override
  void goBallistic(double velocity) {
    if (velocity > 0) expand();
    super.goBallistic(velocity);
  }
}
