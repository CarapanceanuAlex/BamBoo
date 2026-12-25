import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/celebration.dart';
import '../logic/tiers.dart';
import '../logic/time.dart';
import '../router.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/decor.dart';
import '../widgets/loading_state.dart';
import '../widgets/pager_footer.dart';
import '../widgets/perk_pages.dart';
import '../widgets/swipe_burst.dart';
import '../widgets/swipe_pager.dart';

// After a paid test payment: welcome, each unlocked perk, then the way into the app.
// A tier the user does not have goes to Discover.
class PaymentSuccessScreen extends ConsumerStatefulWidget {
  const PaymentSuccessScreen({super.key, required this.tier});

  final TierId? tier;

  @override
  ConsumerState<PaymentSuccessScreen> createState() =>
      _PaymentSuccessScreenState();
}

class _PaymentSuccessScreenState extends ConsumerState<PaymentSuccessScreen> {
  int _page = 0;

  @override
  Widget build(BuildContext context) {
    final plan = ref.watch(planProvider);
    final subscription = plan.subscription;
    if (subscription == null && !plan.failed) return const LoadingState();
    final tier = plan.tier;
    if (tier == TierId.free || widget.tier != tier) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (context.mounted) context.go(Routes.discover);
      });
      return const SizedBox.shrink();
    }
    final unlocked = [
      for (final perk in Perk.values)
        if (perk.valueFor(tier) != null) perk,
    ];
    final colors = context.colors;
    final metrics = context.metrics;
    final renews = subscription?.renewsAt;
    Widget line(String text, TextStyle style) =>
        Text(text, textAlign: TextAlign.center, style: style);

    return Padding(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        0,
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom + context.ui(Spacing.s4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: SwipePager(
              index: _page,
              onIndexChanged: (page) => setState(() => _page = page),
              pages: [
                PhotoPage(
                  photo: celebrationPhotos.first,
                  children: [
                    _Stamp(tier),
                    PageTitle('Welcome to ${tier.label}'),
                    line(
                      'Payment received (test mode — no real money)',
                      metrics.label.copyWith(color: colors.muted),
                    ),
                    line(
                      'Swipe to see what you just unlocked.',
                      metrics.body.copyWith(color: colors.ink),
                    ),
                  ],
                ),
                for (final (i, perk) in unlocked.indexed)
                  PerkPage(
                    perk: perk,
                    tier: tier,
                    photo:
                        celebrationPhotos[(i + 1) % celebrationPhotos.length],
                    active: _page == i + 1,
                  ),
                PhotoPage(
                  photo: couplePhoto,
                  spacing: Spacing.s4,
                  children: [
                    const PageTitle('Ready to find your bookie?'),
                    Button(
                      icon: MdiIcons.cards,
                      label: 'Start swiping',
                      onPressed: () => context.go(Routes.discover),
                    ),
                    if (renews != null)
                      line(
                        'Next renewal: ${longDate(renews)}',
                        metrics.label.copyWith(color: colors.muted),
                      ),
                  ],
                ),
              ],
            ),
          ),
          PagerFooter(
            count: unlocked.length + 2,
            index: _page,
            onNext: () => setState(() => _page++),
          ),
        ],
      ),
    );
  }
}

// The seal stamps in from large, with happy pandas for Bamboo+ and in-love ones for Premium.
// Under reduced motion it only fades.
class _Stamp extends StatefulWidget {
  const _Stamp(this.tier);

  final TierId tier;

  @override
  State<_Stamp> createState() => _StampState();
}

class _StampState extends State<_Stamp> with SingleTickerProviderStateMixin {
  final _bursts = GlobalKey<SwipeBurstsState>();
  late final _time = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 600),
  );

  bool get _premium => widget.tier == TierId.premium;

  @override
  void initState() {
    super.initState();
    _time.forward();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _bursts.currentState?.fire(
        _premium ? SwipeDirection.superlike : SwipeDirection.like,
      );
    });
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = reduceMotion(context);
    return SizedBox(
      height: 110,
      child: Stack(
        fit: StackFit.expand,
        clipBehavior: Clip.none,
        children: [
          Center(
            child: AnimatedBuilder(
              animation: _time,
              child: TierBadge(tier: widget.tier),
              builder: (context, child) {
                final t = reduced
                    ? _time.value
                    : const Interval(
                        0.25,
                        1,
                        curve: Curves.easeOutBack,
                      ).transform(_time.value);
                return Opacity(
                  opacity: (t * 2).clamp(0.0, 1.0),
                  // Twice the badge of a list row.
                  child: Transform.scale(
                    scale: 2 * (reduced ? 1 : 2.2 - 1.2 * t),
                    child: child,
                  ),
                );
              },
            ),
          ),
          // The Like burst starts at 75% across; shifting it left centres it on the badge.
          FractionalTranslation(
            translation: Offset(_premium ? 0 : -0.25, 0),
            child: SwipeBursts(key: _bursts),
          ),
        ],
      ),
    );
  }
}
