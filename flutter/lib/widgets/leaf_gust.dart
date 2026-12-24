import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/leaf_gust.dart';
import '../theme/theme.dart';
import 'decor.dart';

// A new gust waits this long, so fast scrolling doesn't bury the screen.
const _cooldown = Duration(milliseconds: 450);
const _maxGusts = 3;

// Pointers that went down on something whose drags blow no leaves.
final _quiet = <int>{};

// Around a slider, whose drag sets a value.
class NoLeafGust extends StatelessWidget {
  const NoLeafGust({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Listener(
    // Heard before the gust's own listener, which is further out.
    onPointerDown: (event) => _quiet.add(event.pointer),
    child: child,
  );
}

// Over the whole app: a fast swipe blows leaves the way the finger moved. It only watches the raw
// pointers, so it never takes a touch from anything.
class LeafGust extends StatefulWidget {
  const LeafGust({super.key, required this.child});

  final Widget child;

  @override
  State<LeafGust> createState() => _LeafGustState();
}

typedef _Gust = ({Key key, bool horizontal, List<LeafSpec> leaves});

class _LeafGustState extends State<LeafGust> {
  final _down = <int>{};
  // The one finger being read; null once a gesture is ruled out.
  int? _pointer;
  final _samples = <TouchSample>[];
  Timer? _cooling;
  final _gusts = <_Gust>[];

  @override
  void dispose() {
    _cooling?.cancel();
    super.dispose();
  }

  void _sample(PointerEvent event) {
    _samples.add((
      x: event.position.dx,
      y: event.position.dy,
      t: event.timeStamp,
    ));
    // The first one (total travel) and the latest ones (end speed), so a long hold stays small.
    if (_samples.length > 40) _samples.removeRange(1, _samples.length - 29);
  }

  void _onDown(PointerDownEvent event) {
    _down.add(event.pointer);
    _samples.clear();
    // A second finger rules the whole gesture out.
    _pointer = _down.length == 1 && !_quiet.contains(event.pointer)
        ? event.pointer
        : null;
    if (_pointer != null) _sample(event);
  }

  void _onMove(PointerMoveEvent event) {
    if (event.pointer == _pointer) _sample(event);
  }

  void _onEnd(PointerEvent event) {
    _down.remove(event.pointer);
    _quiet.remove(event.pointer);
    if (event.pointer != _pointer) return;
    _pointer = null;
    if (event is! PointerUpEvent) return;
    _sample(event);
    _blow(readGust(_samples));
  }

  void _blow(GustDirection? direction) {
    final size = context.size;
    if (direction == null || size == null || reduceMotion(context)) return;
    if (_cooling?.isActive ?? false) return;
    _cooling = Timer(_cooldown, () {});
    final leaves = gustLeaves(direction, size.width, size.height);
    setState(() {
      _gusts.add((
        key: UniqueKey(),
        horizontal: direction.horizontal,
        leaves: leaves,
      ));
      if (_gusts.length > _maxGusts) _gusts.removeAt(0);
    });
  }

  @override
  Widget build(BuildContext context) {
    // Switched on while leaves fly: they go at once.
    if (reduceMotion(context)) _gusts.clear();
    return Listener(
      behavior: HitTestBehavior.translucent,
      onPointerDown: _onDown,
      onPointerMove: _onMove,
      onPointerUp: _onEnd,
      onPointerCancel: _onEnd,
      child: Stack(
        fit: StackFit.expand,
        children: [
          widget.child,
          IgnorePointer(
            child: ExcludeSemantics(
              // The flight repaints this layer only.
              child: RepaintBoundary(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    for (final gust in _gusts)
                      _Flight(
                        key: gust.key,
                        gust: gust,
                        onDone: () => setState(
                          () => _gusts.removeWhere((g) => g.key == gust.key),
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

class _Flight extends StatefulWidget {
  const _Flight({super.key, required this.gust, required this.onDone});

  final _Gust gust;
  final VoidCallback onDone;

  @override
  State<_Flight> createState() => _FlightState();
}

class _FlightState extends State<_Flight> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: gustMaxMs),
  );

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
    builder: (context, _) =>
        Stack(children: [for (final leaf in widget.gust.leaves) _leaf(leaf)]),
  );

  Widget _leaf(LeafSpec leaf) {
    final ms = _time.value * gustMaxMs;
    final linear = ((ms - leaf.delay) / leaf.duration).clamp(0.0, 1.0);
    final t = 1 - (1 - linear) * (1 - linear);
    final wave = leaf.sway * sin(t * pi * leaf.waves);
    final horizontal = widget.gust.horizontal;
    return Positioned(
      left: 0,
      top: 0,
      child: Transform.translate(
        offset: Offset(
          leaf.fromX + (leaf.toX - leaf.fromX) * t + (horizontal ? 0 : wave),
          leaf.fromY + (leaf.toY - leaf.fromY) * t + (horizontal ? wave : 0),
        ),
        child: Transform.rotate(
          angle: (leaf.startAngle + leaf.spin * t) * pi / 180,
          child: Image.asset(
            'leaf.png',
            package: assetsPackage,
            width: context.ui(leaf.size),
            height: context.ui(leaf.size),
            // Hidden while it waits for its delay, then fades in and out at the ends.
            opacity: AlwaysStoppedAnimation(
              t < 0.08 ? t / 0.08 : (t > 0.6 ? (1 - t) / 0.4 : 1),
            ),
          ),
        ),
      ),
    );
  }
}
