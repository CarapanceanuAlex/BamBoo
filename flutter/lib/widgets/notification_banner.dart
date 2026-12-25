import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/notification.dart';
import '../router.dart';
import '../state/banners.dart';
import '../state/session.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'decor.dart';
import 'photo_image.dart';
import 'poller.dart';

const _showFor = Duration(seconds: 4);
const _enter = Duration(milliseconds: 280);
const _exit = Duration(milliseconds: 180);

// Polls while the app is in front, and shows the first waiting banner.
class NotificationBanner extends ConsumerWidget {
  const NotificationBanner({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ready = ref.watch(sessionProvider.select((s) => s.ready));
    if (!ready) return const SizedBox.shrink();
    final item = ref.watch(bannersProvider.select((q) => q.firstOrNull));
    void poll({bool again = false}) =>
        ref.read(bannersProvider.notifier).poll(again: again);
    return Poller(
      interval: const Duration(seconds: 15),
      onPoll: poll,
      // Coming back: a poll still waiting from before must not stand in for this one.
      onShow: () => poll(again: true),
      // Keyed, so each one gets its own entrance and timer.
      child: item == null
          ? const SizedBox.shrink()
          : Padding(
              // Under the status bar and canopy, where a page's content starts.
              padding: const EdgeInsets.only(top: shellTopSpacer),
              child: _Banner(key: ValueKey(item.id), item: item),
            ),
    );
  }
}

// Slides down under the status bar (fades under reduced motion), hides after 4 seconds, a tap opens
// its page, a drag up sends it away.
class _Banner extends ConsumerStatefulWidget {
  const _Banner({super.key, required this.item});

  final BannerItem item;

  @override
  ConsumerState<_Banner> createState() => _BannerState();
}

class _BannerState extends ConsumerState<_Banner>
    with TickerProviderStateMixin {
  // 0 = hidden, 1 = shown.
  late final _shown = AnimationController(vsync: this);
  // The finger's pull upward.
  late final _drag = AnimationController.unbounded(vsync: this);
  Timer? _timer;
  bool _entered = false;

  BannerItem get _item => widget.item;

  void _dismiss() => ref.read(bannersProvider.notifier).dismiss(_item.id);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_entered) return;
    _entered = true;
    final reduced = reduceMotion(context);
    _shown.animateTo(
      1,
      duration: reduced ? const Duration(milliseconds: 150) : _enter,
      curve: Curves.easeOutCubic,
    );
    if (MediaQuery.supportsAnnounceOf(context)) {
      SemanticsService.sendAnnouncement(
        View.of(context),
        '${_item.title}. ${_item.body}',
        Directionality.of(context),
      );
    }
    _timer = Timer(_showFor, _leave);
  }

  Future<void> _leave() async {
    await _shown.animateBack(
      0,
      duration: reduceMotion(context)
          ? const Duration(milliseconds: 120)
          : _exit,
    );
    if (mounted) _dismiss();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _shown.dispose();
    _drag.dispose();
    super.dispose();
  }

  void _open() {
    final router = ref.read(routerProvider);
    final url = _item.url;
    _dismiss();
    final pages = router.routerDelegate.currentConfiguration.matches;
    final path = Uri.parse(url).path;
    // The page already on top is not stacked a second time.
    if (pages.last.matchedLocation == path) return;
    if (url == Routes.matches) {
      // A tab cannot be pushed, and going there would drop pushed pages, unsaved ones too.
      if (pages.length == 1) router.go(url);
      return;
    }
    final below = pages.where((p) => p.matchedLocation == path).lastOrNull;
    if (below != null && url.startsWith(Routes.chat(''))) {
      // The same chat lower down: back to it, not a second copy.
      router.routerDelegate.navigatorKey.currentState!.popUntil(
        (route) => switch (route.settings) {
          Page(:final key) => key == below.pageKey,
          _ => false,
        },
      );
    } else {
      // Pushed, so an unsaved page underneath is kept.
      router.push(url);
    }
  }

  void _release(DragEndDetails details) {
    if (_drag.value < -30 || (details.primaryVelocity ?? 0) < -500) {
      _dismiss();
    } else {
      _drag.animateTo(
        0,
        duration: reduceMotion(context)
            ? Duration.zero
            : const Duration(milliseconds: 150),
      );
    }
  }

  Widget _icon(BuildContext context) {
    final panda = _item.panda;
    if (panda != null) {
      return PandaAvatar(name: panda.name, photos: panda.photos, size: 44);
    }
    if (_item.kind == NotificationKind.earnings) {
      return CurrencyIcon(kind: CurrencyKind.coin, size: context.ui(40));
    }
    return Icon(
      _item.kind == NotificationKind.superLike ? MdiIcons.star : MdiIcons.heart,
      size: context.ui(36),
      color: context.colors.gold,
    );
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    final away = sceneTop(context) + context.ui(110);
    final card = Container(
      padding: EdgeInsets.all(context.ui(Spacing.s3)),
      decoration: BoxDecoration(
        color: colors.card,
        border: Border.all(color: colors.primary, width: 2),
        borderRadius: BorderRadius.circular(Radii.card),
        boxShadow: [Shadows.section.of(colors.shadow)],
      ),
      child: Row(
        spacing: context.ui(Spacing.s3),
        children: [
          _icon(context),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _item.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: metrics.body.copyWith(
                    color: colors.ink,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                Text(
                  _item.body,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: metrics.caption.copyWith(color: colors.muted),
                ),
              ],
            ),
          ),
        ],
      ),
    );
    return AnimatedBuilder(
      animation: Listenable.merge([_shown, _drag]),
      builder: (context, child) => Opacity(
        opacity: _shown.value,
        // Kept readable while still invisible in the first frame.
        alwaysIncludeSemantics: true,
        child: Transform.translate(
          offset: Offset(
            0,
            reduceMotion(context) ? 0 : (_shown.value - 1) * away + _drag.value,
          ),
          child: child,
        ),
      ),
      child: Semantics(
        container: true,
        button: true,
        label: '${_item.title}. ${_item.body}',
        excludeSemantics: true,
        onTap: _open,
        onDismiss: _dismiss,
        child: GestureDetector(
          onTap: _open,
          onVerticalDragUpdate: (details) {
            final next = _drag.value + details.delta.dy;
            _drag.value = next < 0 ? next : 0;
          },
          onVerticalDragEnd: _release,
          // Above the navigator there is no text style of its own.
          child: Material(type: MaterialType.transparency, child: card),
        ),
      ),
    );
  }
}
