import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../state/mood.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/bamboo_counter.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_state.dart';
import '../widgets/loading_state.dart';
import '../widgets/mood_reel.dart';
import '../widgets/poller.dart';
import '../widgets/pressable.dart';
import '../widgets/text_link.dart';

// BamBOOning: creators' posts as full-page reels, one per page.
class BamboonScreen extends ConsumerStatefulWidget {
  const BamboonScreen({super.key});

  @override
  ConsumerState<BamboonScreen> createState() => _BamboonScreenState();
}

class _BamboonScreenState extends ConsumerState<BamboonScreen> {
  final _pages = PageController();
  // The posts on screen, and how many of mine had been published by then.
  List<String> _shown = const [];
  late int _created;

  @override
  void initState() {
    super.initState();
    _created = ref.read(moodProvider).created;
  }

  // A re-read keeps the post in view, wherever it now is; a post of mine just published is the
  // first page, so that is shown.
  void _keepPlace(List<String> next, int created) {
    final published = created != _created;
    _created = created;
    final before = _shown;
    _shown = next;
    if (!_pages.hasClients || !_pages.position.hasPixels) return;
    if (next.isEmpty || (!published && listEquals(before, next))) return;
    final page = _pages.page!.round();
    var target = 0;
    if (!published) {
      if (page >= before.length) return;
      target = next.indexOf(before[page]);
      // Gone: stay near its place.
      if (target < 0) target = min(page, next.length - 1);
      if (target == page) return;
    }
    // No notification or ballistics: the coming layout has the new pages.
    _pages.position.correctPixels(target * _pages.position.viewportDimension);
  }

  @override
  void dispose() {
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final status = ref.watch(moodProvider.select((m) => m.status));
    final stale = ref.watch(
      moodProvider.select((m) => m.failed && m.posts != null),
    );
    final posts = ref.watch(moodPostsProvider);
    final store = ref.read(moodProvider.notifier);
    final reload = store.reload;
    _keepPlace([
      for (final post in posts) post.id,
    ], ref.watch(moodProvider.select((m) => m.created)));
    final row = max(minTouchTarget, context.ui(48));
    final gap = context.ui(Spacing.s3);
    final overlay = sceneTop(context) + gap + row + gap;
    return Poller(
      interval: const Duration(minutes: 5),
      onPoll: store.refreshIfOld,
      onShow: store.refreshIfOld,
      child: Padding(
        padding: EdgeInsets.only(bottom: bottomNavHeight(context)),
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (status == MoodStatus.ready && posts.isNotEmpty)
              PageView.builder(
                controller: _pages,
                scrollDirection: Axis.vertical,
                itemCount: posts.length,
                findChildIndexCallback: (key) {
                  final index = posts.indexWhere((p) => ValueKey(p.id) == key);
                  return index < 0 ? null : index;
                },
                itemBuilder: (_, i) => MoodReel(
                  key: ValueKey(posts[i].id),
                  post: posts[i],
                  topInset: overlay,
                ),
              )
            else
              Padding(
                padding: EdgeInsets.only(top: overlay),
                child: Center(
                  child: SingleChildScrollView(
                    child: switch (status) {
                      MoodStatus.loading => const LoadingState(),
                      MoodStatus.error => ErrorState(
                        message: 'The feed could not be loaded.',
                        onRetry: reload,
                      ),
                      MoodStatus.ready => const EmptyState(
                        emoji: 'expressionless',
                        title: 'Nothing here yet',
                        message:
                            'New posts from the creators will show up here.',
                      ),
                    },
                  ),
                ),
              ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: Column(
                children: [
                  _TopBar(height: row, gap: gap),
                  if (stale)
                    ColoredBox(
                      color: context.colors.cardOverlay,
                      child: TextLink(
                        text: 'The feed could not be refreshed. Try again',
                        style: context.metrics.caption,
                        padding: const EdgeInsets.symmetric(
                          horizontal: Spacing.gutter,
                        ),
                        onTap: reload,
                      ),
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

// Over the page, on a see-through band of the page colour so it reads on any photo. Only the
// counter and the button take touches.
class _TopBar extends StatelessWidget {
  const _TopBar({required this.height, required this.gap});

  final double height;
  final double gap;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final title = context.metrics.title.copyWith(color: colors.ink);
    return Stack(
      clipBehavior: Clip.none,
      children: [
        Positioned.fill(
          child: IgnorePointer(
            child: ColoredBox(color: colors.background.withValues(alpha: 0.8)),
          ),
        ),
        Positioned(
          left: 0,
          right: 0,
          bottom: -context.ui(12),
          height: context.ui(12),
          child: IgnorePointer(
            child: ColoredBox(color: colors.background.withValues(alpha: 0.4)),
          ),
        ),
        Padding(
          padding: EdgeInsets.fromLTRB(
            context.ui(Spacing.s6),
            sceneTop(context) + gap,
            context.ui(Spacing.s6),
            gap,
          ),
          child: SizedBox(
            height: height,
            child: Row(
              spacing: gap,
              children: [
                const Flexible(child: BambooCounter()),
                Expanded(
                  child: FittedBox(
                    fit: BoxFit.scaleDown,
                    alignment: Alignment.centerRight,
                    child: Semantics(
                      header: true,
                      label: 'BamBOOning',
                      excludeSemantics: true,
                      child: Text.rich(
                        TextSpan(
                          children: [
                            const TextSpan(text: 'Bam'),
                            TextSpan(
                              text: 'BOO',
                              style: TextStyle(color: colors.primary),
                            ),
                            const TextSpan(text: 'ning'),
                          ],
                        ),
                        style: title,
                      ),
                    ),
                  ),
                ),
                Pressable(
                  label: 'Creator earnings',
                  borderRadius: BorderRadius.circular(Radii.pill),
                  onTap: () => context.push(Routes.earnings),
                  child: Container(
                    width: minTouchTarget,
                    height: minTouchTarget,
                    decoration: BoxDecoration(
                      color: colors.card,
                      border: Border.all(color: colors.border),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(
                      MdiIcons.cashMultiple,
                      size: context.ui(22),
                      color: colors.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
