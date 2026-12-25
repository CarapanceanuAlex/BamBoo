import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../state/wallet.dart';
import '../theme/theme.dart';
import 'bamboo_flight.dart';
import 'count_up.dart';
import 'decor.dart';
import 'pressable.dart';

// Top left of a tab: the bamboo and coin balances. A link to the Shop, except on the Shop itself.
class BambooCounter extends ConsumerWidget {
  const BambooCounter({
    super.key,
    this.link = true,
    this.flight = const FlightView(),
    this.bambooKey,
  });

  final bool link;
  // Lags the wallet while bundles are in the air.
  final FlightView flight;
  // Marks where they land.
  final Key? bambooKey;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final wallet = ref.watch(walletProvider);
    if (wallet == null) return const SizedBox.shrink();
    const digits = [FontFeature.tabularFigures()];
    final ink = context.colors.ink;
    Widget balance(bool coin, int value, double size, TextStyle style) => Row(
      mainAxisSize: MainAxisSize.min,
      spacing: context.ui(Spacing.s1),
      children: [
        CurrencyIcon(
          kind: coin ? CurrencyKind.coin : CurrencyKind.bamboo,
          size: context.ui(size),
        ),
        Text(
          '$value',
          style: style.copyWith(color: ink, fontFeatures: digits),
        ),
      ],
    );
    final balances = '${wallet.bamboo} bamboo, ${wallet.coins} coins';
    final content = ConstrainedBox(
      constraints: const BoxConstraints(
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
      ),
      child: FittedBox(
        fit: BoxFit.scaleDown,
        alignment: Alignment.centerLeft,
        child: Row(
          spacing: context.ui(Spacing.s2),
          children: [
            Stack(
              key: bambooKey,
              clipBehavior: Clip.none,
              children: [
                _Bump(
                  landings: flight.landings,
                  spends: flight.spends,
                  child: balance(
                    false,
                    flight.bamboo ?? wallet.bamboo,
                    40,
                    context.metrics.heading,
                  ),
                ),
                if (flight.spends > 0)
                  Positioned(
                    left: 0,
                    bottom: 0,
                    child: _Spent(
                      key: ValueKey(flight.spends),
                      amount: flight.spent,
                    ),
                  ),
              ],
            ),
            CountUp(
              wallet.coins,
              builder: (coins) =>
                  balance(true, coins, 32, context.metrics.section),
            ),
          ],
        ),
      ),
    );
    return link
        ? Pressable(
            label: '$balances. Open the Shop',
            onTap: () => context.go(Routes.shop),
            child: content,
          )
        : Semantics(
            container: true,
            excludeSemantics: true,
            label: balances,
            child: content,
          );
  }
}

// Grows when a bundle lands, dips when bamboo is spent.
class _Bump extends StatefulWidget {
  const _Bump({
    required this.landings,
    required this.spends,
    required this.child,
  });

  final int landings;
  final int spends;
  final Widget child;

  @override
  State<_Bump> createState() => _BumpState();
}

class _BumpState extends State<_Bump> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 260),
  );
  double _amount = 0;

  @override
  void didUpdateWidget(_Bump old) {
    super.didUpdateWidget(old);
    final landed = widget.landings != old.landings;
    if (!landed && widget.spends == old.spends) return;
    _amount = landed ? 0.15 : -0.15;
    _time.forward(from: 0);
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _time,
    child: widget.child,
    builder: (_, child) => Transform.scale(
      scale: 1 + _amount * sin(_time.value * pi),
      child: child,
    ),
  );
}

// The "−amount" that floats down and fades after a purchase.
class _Spent extends StatelessWidget {
  const _Spent({super.key, required this.amount});

  final int amount;

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: ExcludeSemantics(
      child: TweenAnimationBuilder<double>(
        tween: Tween(begin: 0, end: 1),
        duration: const Duration(milliseconds: 900),
        builder: (context, t, _) => Transform.translate(
          offset: Offset(0, context.ui(6) + t * 22),
          child: Opacity(
            opacity: 1 - t,
            child: Text(
              '−$amount',
              style: context.metrics.label.copyWith(
                color: context.colors.danger,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
