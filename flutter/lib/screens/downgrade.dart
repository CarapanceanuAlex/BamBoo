import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_error.dart';
import '../logic/celebration.dart';
import '../logic/tiers.dart';
import '../router.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/field_error.dart';
import '../widgets/loading_state.dart';
import '../widgets/pager_footer.dart';
import '../widgets/perk_pages.dart';
import '../widgets/screen_header.dart';
import '../widgets/swipe_pager.dart';
import '../widgets/text_link.dart';

// "Switch to Free" lands here first: what the plan gives that Free does not, then one sad panda
// and the choice. Free users have nothing to lose and go to the Shop.
class DowngradeScreen extends ConsumerStatefulWidget {
  const DowngradeScreen({super.key});

  @override
  ConsumerState<DowngradeScreen> createState() => _DowngradeScreenState();
}

class _DowngradeScreenState extends ConsumerState<DowngradeScreen> {
  int _page = 0;
  // Set for the whole switch: the plan turns Free under this page, which then goes back.
  bool _leaving = false;
  String _error = '';
  // Kept, so the page does not change while it is left.
  TierId _tier = TierId.free;

  Future<void> _leave() async {
    if (_leaving) return;
    setState(() {
      _leaving = true;
      _error = '';
    });
    try {
      await ref.read(subscriptionProvider.notifier).cancelPlan();
      if (mounted) context.pop();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _leaving = false;
        _error = userMessage(error, 'Could not change your plan. Try again.');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final plan = ref.watch(planProvider);
    if (!_leaving) {
      if (plan.subscription == null && !plan.failed) {
        return const LoadingState();
      }
      _tier = plan.tier;
      if (_tier == TierId.free) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) context.go(Routes.shop);
        });
        return const SizedBox.shrink();
      }
    }
    final tier = _tier;
    final name = tier.label;
    final lost = [
      for (final perk in Perk.values)
        if (perk.valueFor(tier) != null &&
            perk.valueFor(tier) != perk.valueFor(TierId.free))
          perk,
    ];
    final count = lost.length + 2;
    final colors = context.colors;
    final metrics = context.metrics;
    Widget line(String text, TextStyle style) =>
        Text(text, textAlign: TextAlign.center, style: style);

    return Padding(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        context.ui(Spacing.s3),
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom + context.ui(Spacing.s4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Align(
            alignment: Alignment.centerLeft,
            child: HeaderButton(
              label: 'Keep $name',
              icon: MdiIcons.close,
              onTap: context.pop,
            ),
          ),
          Expanded(
            child: SwipePager(
              index: _page,
              onIndexChanged: (page) => setState(() => _page = page),
              pages: [
                PhotoPage(
                  photo: celebrationPhotos.first,
                  children: [
                    const PageTitle('Are you sure you want to leave us?'),
                    line(
                      "Here's what you will lose with $name:",
                      metrics.button.copyWith(
                        color: colors.ink,
                        fontWeight: FontWeight.w400,
                      ),
                    ),
                    line(
                      'Swipe to see each one.',
                      metrics.label.copyWith(color: colors.muted),
                    ),
                  ],
                ),
                for (final (i, perk) in lost.indexed)
                  PerkPage(
                    perk: perk,
                    tier: tier,
                    photo:
                        celebrationPhotos[(i + 1) % celebrationPhotos.length],
                    losing: true,
                    active: _page == i + 1,
                  ),
                PhotoPage(
                  photo: sadPhoto,
                  spacing: Spacing.s4,
                  children: [
                    const PageTitle("We'll miss you"),
                    line(
                      'Free starts right away. Test mode: nothing was charged, so nothing is refunded.',
                      metrics.body.copyWith(color: colors.ink),
                    ),
                    Button(
                      icon: MdiIcons.heart,
                      label: 'Keep $name',
                      onPressed: context.pop,
                    ),
                    // A quiet link, so keeping the plan stays the obvious choice.
                    Center(
                      child: TextLink(
                        text: _leaving ? 'Switching…' : 'Switch to Free',
                        color: colors.danger,
                        style: metrics.label.copyWith(
                          decoration: TextDecoration.underline,
                        ),
                        padding: EdgeInsets.symmetric(
                          horizontal: context.ui(Spacing.s3),
                        ),
                        onTap: _leaving ? null : _leave,
                      ),
                    ),
                    if (_error.isNotEmpty) Center(child: FieldError(_error)),
                  ],
                ),
              ],
            ),
          ),
          PagerFooter(
            count: count,
            index: _page,
            onNext: () => setState(() => _page++),
          ),
        ],
      ),
    );
  }
}
