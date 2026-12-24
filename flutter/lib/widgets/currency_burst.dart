import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/currency_burst.dart';
import '../state/payments.dart';
import '../theme/theme.dart';
import 'decor.dart';

// The last purchase to celebrate; `count` tells a new one from the same kind again.
class CurrencyBurstNotifier
    extends Notifier<({int count, CurrencyKind kind})?> {
  @override
  ({int count, CurrencyKind kind})? build() {
    ref.listen(paymentsProvider.select((p) => p.packsPaid), (before, paid) {
      if (paid > (before ?? 0)) fire(CurrencyKind.coin);
    });
    return null;
  }

  // Sends a rising swarm of that currency up the screen.
  void fire(CurrencyKind kind) =>
      state = (count: (state?.count ?? 0) + 1, kind: kind);
}

final currencyBurstProvider =
    NotifierProvider<CurrencyBurstNotifier, ({int count, CurrencyKind kind})?>(
      CurrencyBurstNotifier.new,
    );

// Above every screen; never takes touches, and off under reduced motion.
class CurrencyBurst extends ConsumerStatefulWidget {
  const CurrencyBurst({super.key, required this.child});

  final Widget child;

  @override
  ConsumerState<CurrencyBurst> createState() => _CurrencyBurstState();
}

class _CurrencyBurstState extends ConsumerState<CurrencyBurst> {
  final _bursts = <(Key, CurrencyKind)>[];

  @override
  Widget build(BuildContext context) {
    ref.listen(currencyBurstProvider, (_, burst) {
      if (burst == null || reduceMotion(context)) return;
      setState(() {
        _bursts.add((UniqueKey(), burst.kind));
        if (_bursts.length > 3) _bursts.removeAt(0);
      });
    });
    return Stack(
      fit: StackFit.expand,
      children: [
        widget.child,
        IgnorePointer(
          child: ExcludeSemantics(
            child: LayoutBuilder(
              builder: (context, box) => Stack(
                children: [
                  for (final (key, kind) in _bursts)
                    Positioned.fill(
                      key: key,
                      child: _Burst(
                        kind: kind,
                        area: box.biggest,
                        onDone: () => setState(
                          () => _bursts.removeWhere((b) => b.$1 == key),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

class _Burst extends StatefulWidget {
  const _Burst({required this.kind, required this.area, required this.onDone});

  final CurrencyKind kind;
  final Size area;
  final VoidCallback onDone;

  @override
  State<_Burst> createState() => _BurstState();
}

class _BurstState extends State<_Burst> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: burstMaxMs),
  );
  late final _pieces = risingPieces(widget.area.width, widget.area.height);

  @override
  void initState() {
    super.initState();
    _time.forward().then((_) => widget.onDone());
  }

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _time,
    builder: (context, _) => Stack(
      clipBehavior: Clip.hardEdge,
      children: [for (final piece in _pieces) _piece(context, piece)],
    ),
  );

  Widget _piece(BuildContext context, RiseSpec piece) {
    final ms = _time.value * burstMaxMs;
    final linear = ((ms - piece.delayMs) / piece.durationMs).clamp(0.0, 1.0);
    final t = Curves.easeOutCubic.transform(linear);
    final size = context.ui(piece.size);
    // Hidden while it waits, then fades in fast and out near the top.
    final opacity = t < 0.06
        ? t / 0.06
        : t > 0.75
        ? (1 - t) / 0.25
        : 1.0;
    return Positioned(
      left: piece.x + piece.sway * sin(t * pi * piece.waves),
      top: piece.fromY + (piece.toY - piece.fromY) * t,
      child: Opacity(
        opacity: opacity.clamp(0.0, 1.0),
        child: Transform.rotate(
          angle: (piece.startDegrees + piece.spinDegrees * t) * pi / 180,
          child: Transform.scale(
            scale: 0.7 + 0.3 * min(1, t * 4),
            child: CurrencyIcon(kind: widget.kind, size: size),
          ),
        ),
      ),
    );
  }
}
