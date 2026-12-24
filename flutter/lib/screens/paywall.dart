import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show OverflowBoxFit;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/payments.dart';
import '../logic/tiers.dart';
import '../router.dart';
import '../state/payments.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/card.dart';
import '../widgets/checkout.dart';
import '../widgets/current_pill.dart';
import '../widgets/decor.dart';
import '../widgets/pressable.dart';
import '../widgets/settings_page.dart';
import '../widgets/text_link.dart';

// Mollie test-mode checkout. `perk` highlights that perk and preselects the cheapest plan that has
// it; `plan` preselects a plan; `welcome` (after the first profile setup) offers "Maybe later".
class PaywallScreen extends ConsumerStatefulWidget {
  const PaywallScreen({super.key, this.perk, this.plan, this.welcome = false});

  final Perk? perk;
  final TierId? plan;
  final bool welcome;

  @override
  ConsumerState<PaywallScreen> createState() => _PaywallScreenState();
}

class _PaywallScreenState extends ConsumerState<PaywallScreen> {
  late final PaymentsNotifier _payments;
  TierId? _picked;

  @override
  void initState() {
    super.initState();
    _payments = ref.read(paymentsProvider.notifier);
  }

  @override
  void dispose() {
    // Providers cannot change while the tree is being torn down.
    final payments = _payments;
    Future.microtask(() => payments.dismiss(PaymentKind.plan));
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final plan = ref.watch(planProvider);
    final tier = plan.tier;
    final perk = widget.perk;
    // Without a perk, suggest the next plan up.
    final suggested =
        perk?.unlockedBy ??
        (tier == TierId.free ? TierId.plus : TierId.premium);
    final selected = _picked ?? widget.plan ?? suggested;
    final colors = context.colors;
    final metrics = context.metrics;

    return SettingsPage(
      title: 'Go further',
      status: plan.subscription != null
          ? PageStatus.ready
          : plan.failed
          ? PageStatus.error
          : PageStatus.loading,
      onRetry: ref.read(subscriptionProvider.notifier).reload,
      trailing: widget.welcome
          ? TextLink(
              text: 'Maybe later',
              style: metrics.body.copyWith(fontWeight: FontWeight.w700),
              padding: EdgeInsets.symmetric(horizontal: context.ui(Spacing.s2)),
              onTap: context.pop,
            )
          : null,
      children: [
        Text(
          'Test mode: payments go through Mollie test checkout, no real money.',
          style: metrics.caption.copyWith(
            color: colors.muted,
            fontWeight: FontWeight.w700,
          ),
        ),
        const PaymentNoticeCard(kind: PaymentKind.plan),
        _PlanCarousel(
          current: tier,
          selected: selected,
          onSelected: (id) => setState(() => _picked = id),
        ),
        _Perks(tier: selected, highlighted: perk),
        if (perk == Perk.superLikes || perk == Perk.undos)
          Button(
            variant: ButtonVariant.secondary,
            leading: CurrencyIcon(
              kind: CurrencyKind.bamboo,
              size: context.ui(24),
            ),
            label: 'Or get extras with bamboo in the Shop',
            onPressed: () => context.go(Routes.shop),
          ),
        Button(
          shiny: selected != TierId.free,
          variant: ButtonVariant.gold,
          label: selected == tier ? 'Your current plan' : 'Continue',
          disabled: selected == tier,
          // Free needs no payment: the downgrade pages show what is lost, then switch.
          onPressed: () => selected == TierId.free
              ? context.push(Routes.downgrade)
              : showCheckout(
                  context,
                  product: PlanProduct(selected),
                  title: 'Get ${selected.label}?',
                  banner: 'Test mode: Mollie test payment, no real money',
                  message:
                      '${selected.label} costs ${formatPrice(selected)}. You pay the first month on the Mollie test page; no real card is needed.',
                ),
        ),
      ],
    );
  }
}

// Plan cards scroll sideways with the next one peeking in.
const _cardShare = 0.72;
const _cardGap = 12.0;

class _PlanCarousel extends StatefulWidget {
  const _PlanCarousel({
    required this.current,
    required this.selected,
    required this.onSelected,
  });

  final TierId current;
  final TierId selected;
  final ValueChanged<TierId> onSelected;

  @override
  State<_PlanCarousel> createState() => _PlanCarouselState();
}

class _PlanCarouselState extends State<_PlanCarousel> {
  ScrollController? _scroll;
  // A tap scrolls past other cards without picking them.
  bool _gliding = false;

  @override
  void dispose() {
    _scroll?.dispose();
    super.dispose();
  }

  Future<void> _pick(TierId id, double interval) async {
    widget.onSelected(id);
    final scroll = _scroll!;
    final to = min(id.index * interval, scroll.position.maxScrollExtent);
    if (reduceMotion(context)) {
      _gliding = true;
      scroll.jumpTo(to);
      _gliding = false;
      return;
    }
    _gliding = true;
    await scroll.animateTo(
      to,
      duration: const Duration(milliseconds: 300),
      curve: Curves.easeOut,
    );
    _gliding = false;
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      // Bleeds to the screen edges.
      final width = box.maxWidth + 2 * Spacing.gutter;
      final gap = context.ui(_cardGap);
      final card = (width * _cardShare).roundToDouble();
      final interval = card + gap;
      final end = TierId.values.length * interval - gap + 2 * Spacing.gutter;
      final scroll = _scroll ??= ScrollController(
        initialScrollOffset: min(
          widget.selected.index * interval,
          max(0, end - width),
        ),
      );
      return OverflowBox(
        fit: OverflowBoxFit.deferToChild,
        minWidth: width,
        maxWidth: width,
        child: NotificationListener<ScrollUpdateNotification>(
          onNotification: (scrolled) {
            if (_gliding) return false;
            final index = (scrolled.metrics.pixels / interval).round().clamp(
              0,
              TierId.values.length - 1,
            );
            final id = TierId.values[index];
            if (id != widget.selected) widget.onSelected(id);
            return false;
          },
          child: SingleChildScrollView(
            controller: scroll,
            scrollDirection: Axis.horizontal,
            physics: _SnapPhysics(interval),
            padding: const EdgeInsets.symmetric(horizontal: Spacing.gutter),
            child: IntrinsicHeight(
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: gap,
                children: [
                  for (final id in TierId.values)
                    SizedBox(width: card, child: _card(context, id, interval)),
                ],
              ),
            ),
          ),
        ),
      );
    },
  );

  Widget _card(BuildContext context, TierId id, double interval) {
    final colors = context.colors;
    final metrics = context.metrics;
    final current = id == widget.current;
    final selected = id == widget.selected;
    final radius = BorderRadius.circular(Radii.frame);
    return Pressable(
      label:
          '${id.label}, ${formatPrice(id)}${current ? ', current plan' : ''}',
      radio: true,
      checked: selected,
      borderRadius: radius,
      onTap: () => _pick(id, interval),
      child: Container(
        padding: const EdgeInsets.all(2),
        decoration: BoxDecoration(
          border: Border.all(
            color: selected ? colors.gold : Colors.transparent,
            width: 2,
          ),
          borderRadius: radius,
        ),
        child: BambooCard(
          padding: EdgeInsets.all(context.ui(Spacing.s4)),
          shadow: Shadows.section.of(colors.shadow),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 114),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              spacing: context.ui(Spacing.s3),
              children: [
                Row(
                  spacing: context.ui(Spacing.s2),
                  children: [
                    Expanded(
                      child: Row(
                        spacing: context.ui(Spacing.s2),
                        children: [
                          Flexible(
                            child: Text(
                              id.label,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: metrics.section.copyWith(
                                color: colors.ink,
                              ),
                            ),
                          ),
                          TierBadge(tier: id, small: true),
                        ],
                      ),
                    ),
                    if (selected)
                      Icon(
                        MdiIcons.check,
                        size: context.ui(24),
                        color: colors.gold,
                      ),
                  ],
                ),
                if (current) const CurrentPill(),
                Text(
                  formatPrice(id),
                  style: metrics.button.copyWith(color: colors.ink),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

// A fling or a release comes to rest on a card.
class _SnapPhysics extends ScrollPhysics {
  const _SnapPhysics(this.interval, {super.parent});

  final double interval;

  @override
  _SnapPhysics applyTo(ScrollPhysics? ancestor) =>
      _SnapPhysics(interval, parent: buildParent(ancestor));

  @override
  Simulation? createBallisticSimulation(
    ScrollMetrics position,
    double velocity,
  ) {
    if (position.outOfRange) {
      return super.createBallisticSimulation(position, velocity);
    }
    final tolerance = toleranceFor(position);
    var page = position.pixels / interval;
    if (velocity.abs() > tolerance.velocity) page += velocity.sign / 2;
    final target = (page.round() * interval).clamp(
      position.minScrollExtent,
      position.maxScrollExtent,
    );
    if ((target - position.pixels).abs() < tolerance.distance) return null;
    return ScrollSpringSimulation(
      spring,
      position.pixels,
      target,
      velocity,
      tolerance: tolerance,
    );
  }
}

class _Perks extends StatelessWidget {
  const _Perks({required this.tier, required this.highlighted});

  final TierId tier;
  final Perk? highlighted;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    return BambooCard(
      padding: EdgeInsets.all(context.ui(Spacing.s4)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s2),
        children: [
          Text(
            'Included with ${tier.label}',
            textAlign: TextAlign.center,
            style: metrics.meta.copyWith(color: colors.muted),
          ),
          for (final perk in Perk.values)
            if (perk.valueFor(tier) case final value?)
              MergeSemantics(
                child: Semantics(
                  selected: perk == highlighted ? true : null,
                  child: Container(
                    padding: EdgeInsets.all(context.ui(Spacing.s1)),
                    decoration: BoxDecoration(
                      color: perk == highlighted ? colors.secondary : null,
                      borderRadius: BorderRadius.circular(Radii.md),
                    ),
                    child: Row(
                      spacing: context.ui(Spacing.s3),
                      children: [
                        Icon(
                          MdiIcons.check,
                          size: context.ui(20),
                          color: colors.primary,
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                perk.label,
                                style: metrics.body.copyWith(
                                  color: colors.ink,
                                  fontWeight: perk == highlighted
                                      ? FontWeight.w800
                                      : FontWeight.w700,
                                ),
                              ),
                              Text(
                                value,
                                style: metrics.caption.copyWith(
                                  color: perk == highlighted
                                      ? colors.ink
                                      : colors.muted,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
        ],
      ),
    );
  }
}
