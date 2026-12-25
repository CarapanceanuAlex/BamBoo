import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../logic/payments.dart';
import '../../logic/tiers.dart';
import '../../logic/time.dart';
import '../../router.dart';
import '../../state/subscription.dart';
import '../../theme/icons.dart';
import '../../theme/theme.dart';
import '../../widgets/card.dart';
import '../../widgets/checkout.dart';
import '../../widgets/menu_row.dart';
import '../../widgets/settings_page.dart';

const _usageRows = [
  (Perk.likes, 'Likes today'),
  (Perk.superLikes, 'Super-likes today'),
  (Perk.undos, 'Undos today'),
];

// Current plan, renewal and today's usage.
class SubscriptionScreen extends ConsumerWidget {
  const SubscriptionScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final plan = ref.watch(planProvider);
    final subscription = plan.subscription;
    final tier = plan.tier;
    final colors = context.colors;
    final metrics = context.metrics;
    final label = metrics.label.copyWith(
      color: colors.ink,
      fontWeight: FontWeight.w400,
    );
    Widget card(
      List<Widget> children, {
      double vertical = Spacing.s4,
      double spacing = Spacing.s2,
    }) => BambooCard(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s4),
        vertical: context.ui(vertical),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(spacing),
        children: children,
      ),
    );
    final usage = subscription == null
        ? null
        : currentUsage(subscription.usage, DateTime.now());
    final renews = subscription?.renewsAt;
    return SettingsPage(
      title: 'Your plan',
      status: subscription != null
          ? PageStatus.ready
          : plan.failed
          ? PageStatus.error
          : PageStatus.loading,
      onRetry: ref.read(subscriptionProvider.notifier).reload,
      children: [
        if (usage != null) ...[
          const PaymentNoticeCard(kind: PaymentKind.plan),
          Text(
            'Test mode: no real payment is made.',
            style: metrics.caption.copyWith(
              color: colors.muted,
              fontWeight: FontWeight.w700,
            ),
          ),
          card([
            Text(
              tier.label,
              style: metrics.section.copyWith(color: colors.ink),
            ),
            Text(formatPrice(tier), style: label.copyWith(color: colors.muted)),
            Text(
              renews == null
                  ? 'No renewal: you are on the free plan.'
                  : 'Renews on ${longDate(renews)}',
              style: label,
            ),
          ], spacing: Spacing.s1),
          card([
            for (final (kind, name) in _usageRows)
              // The count drops below its name when both do not fit on one line.
              MergeSemantics(
                child: Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  spacing: context.ui(Spacing.s2),
                  children: [
                    Text(name, style: label),
                    Text(
                      '${usage.of(kind)} / ${dailyLimit(tier, kind) ?? 'unlimited'}',
                      style: metrics.label.copyWith(color: colors.ink),
                    ),
                  ],
                ),
              ),
            Text(
              'Counters start over at midnight.',
              style: metrics.meta.copyWith(color: colors.muted),
            ),
          ]),
          card([
            MenuRow(
              icon: MdiIcons.swapHorizontal,
              label: tier == TierId.free ? 'See plans' : 'Change plan',
              onTap: () => context.push(Routes.paywall),
            ),
            if (tier != TierId.free)
              MenuRow(
                icon: MdiIcons.closeCircleOutline,
                label: 'Cancel subscription',
                danger: true,
                onTap: () => context.push(Routes.downgrade),
              ),
          ], vertical: Spacing.s1),
        ],
      ],
    );
  }
}
