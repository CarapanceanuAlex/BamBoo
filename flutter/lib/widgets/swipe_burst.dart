import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/tiers.dart';
import '../theme/theme.dart';
import 'decor.dart';

// Start point as a fraction of the deck, then travel in px.
typedef _Particle = ({
  Alignment from,
  Offset travel,
  double size,
  double degrees,
});

// Fixed layouts (no randomness), as in Expo.
List<_Particle> _particles(SwipeDirection direction) {
  Offset polar(double degrees, double distance, [double drop = 0]) => Offset(
    cos(degrees * pi / 180) * distance,
    sin(degrees * pi / 180) * distance + drop,
  );
  Alignment at(double x, double y) => Alignment(x * 2 - 1, y * 2 - 1);
  return switch (direction) {
    // Happy pandas spray out toward the right.
    SwipeDirection.like => [
      for (var i = 0; i < 8; i++)
        (
          from: at(0.75, 0.5),
          travel: polar((i - 3.5) / 3.5 * 55, 110 + (i % 3) * 40),
          size: 24 + (i % 3) * 6,
          degrees: i.isOdd ? 120 : -120,
        ),
    ],
    // In-love pandas rise from the bottom centre.
    SwipeDirection.superlike => [
      for (var i = 0; i < 8; i++)
        (
          from: at(0.5, 0.65),
          travel: polar(-90 + (i - 3.5) * 14, 150 + (i % 3) * 50),
          size: 22 + (i % 3) * 8,
          degrees: i.isOdd ? 90 : -90,
        ),
    ],
    // Sad pandas droop out toward the left.
    SwipeDirection.pass => [
      for (var i = 0; i < 6; i++)
        (
          from: at(0.25, 0.45),
          travel: polar(180 + (i - 2.5) / 2.5 * 40, 90 + (i % 3) * 35, 40),
          size: 26 + (i % 3) * 6,
          degrees: i.isOdd ? 20 : -20,
        ),
    ],
  };
}

String _emoji(SwipeDirection direction) => switch (direction) {
  SwipeDirection.pass => 'sad',
  SwipeDirection.like => 'happy',
  SwipeDirection.superlike => 'inlove',
};

// Bursts live in a layer that stays mounted, so the last swipe's burst outlives the deck.
class SwipeBursts extends StatefulWidget {
  const SwipeBursts({super.key});

  @override
  State<SwipeBursts> createState() => SwipeBurstsState();
}

class SwipeBurstsState extends State<SwipeBursts> {
  final _bursts = <(Key, SwipeDirection)>[];

  void fire(SwipeDirection direction) {
    if (reduceMotion(context)) return;
    setState(() => _bursts.add((UniqueKey(), direction)));
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Switched on mid-burst.
    if (reduceMotion(context)) _bursts.clear();
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: ExcludeSemantics(
      child: Stack(
        fit: StackFit.expand,
        children: [
          for (final (key, direction) in _bursts)
            _Burst(
              key: key,
              direction: direction,
              onDone: () => setState(
                () => _bursts.removeWhere((burst) => burst.$1 == key),
              ),
            ),
        ],
      ),
    ),
  );
}

class _Burst extends StatefulWidget {
  const _Burst({super.key, required this.direction, required this.onDone});

  final SwipeDirection direction;
  final VoidCallback onDone;

  @override
  State<_Burst> createState() => _BurstState();
}

class _BurstState extends State<_Burst> with SingleTickerProviderStateMixin {
  late final _time = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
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
  Widget build(BuildContext context) {
    final emoji = _emoji(widget.direction);
    return Stack(
      fit: StackFit.expand,
      children: [
        for (final particle in _particles(widget.direction))
          Align(
            alignment: particle.from,
            child: AnimatedBuilder(
              animation: _time,
              child: Image.asset(
                'emojis/$emoji.png',
                package: assetsPackage,
                width: particle.size,
                height: particle.size,
              ),
              builder: (context, child) {
                // Reanimated's default curve, as in Expo.
                final t = Curves.easeInOutQuad.transform(_time.value);
                // Align keeps the picture inside; Expo centres it on the point.
                final centre =
                    Offset(particle.from.x, particle.from.y) *
                    (particle.size / 2);
                return Transform.translate(
                  offset: centre + particle.travel * t,
                  child: Transform.rotate(
                    angle: particle.degrees * pi / 180 * t,
                    child: Transform.scale(
                      scale: 0.4 + 0.6 * t,
                      child: Opacity(
                        opacity: t < 0.15 ? t / 0.15 : (1 - t) / 0.85,
                        child: child,
                      ),
                    ),
                  ),
                );
              },
            ),
          ),
      ],
    );
  }
}
