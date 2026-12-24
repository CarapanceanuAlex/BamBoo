import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

// Little hearts fan out mostly upwards: angle in degrees (0 = right, -90 = up), distance, size, spin.
const _particles = [
  (angle: -160, distance: 20, size: 9, spin: -25),
  (angle: -125, distance: 26, size: 11, spin: -10),
  (angle: -95, distance: 30, size: 12, spin: 5),
  (angle: -65, distance: 26, size: 10, spin: 15),
  (angle: -30, distance: 21, size: 9, spin: 25),
  (angle: 10, distance: 16, size: 7, spin: 30),
  (angle: 190, distance: 16, size: 7, spin: -30),
];

// The like button beside a panda's message, a Bamboon post or a comment: liking pops the heart and bursts little hearts out of
// it (a plain swap under reduced motion).
class LikeHeart extends StatefulWidget {
  const LikeHeart({
    super.key,
    required this.liked,
    required this.onToggle,
    this.subject = 'message',
    this.size = 18,
    this.disabled = false,
  });

  final bool liked;
  final VoidCallback onToggle;
  // Read by screen readers: "Like <subject>".
  final String subject;
  final double size;
  final bool disabled;

  @override
  State<LikeHeart> createState() => _LikeHeartState();
}

class _LikeHeartState extends State<LikeHeart>
    with SingleTickerProviderStateMixin {
  late final _burst = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 650),
  );
  static final _pop = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 0.6), weight: 1),
    TweenSequenceItem(
      tween: Tween(
        begin: 0.6,
        end: 1.0,
      ).chain(CurveTween(curve: Curves.elasticOut)),
      weight: 5,
    ),
  ]);

  @override
  void dispose() {
    _burst.dispose();
    super.dispose();
  }

  void _press() {
    if (!widget.liked && !reduceMotion(context)) {
      _burst.forward(from: 0);
      HapticFeedback.lightImpact();
    }
    widget.onToggle();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final liked = widget.liked;
    return Pressable(
      label: '${liked ? 'Unlike' : 'Like'} ${widget.subject}',
      selected: liked,
      onTap: widget.disabled ? null : _press,
      borderRadius: BorderRadius.circular(Radii.pill),
      child: Opacity(
        opacity: widget.disabled ? 0.4 : 1,
        child: SizedBox.square(
          dimension: minTouchTarget,
          child: AnimatedBuilder(
            animation: _burst,
            builder: (context, _) {
              final running = liked && _burst.isAnimating;
              final v = Curves.easeOutCubic.transform(_burst.value);
              return Stack(
                alignment: Alignment.center,
                clipBehavior: Clip.none,
                children: [
                  if (running)
                    for (final p in _particles)
                      IgnorePointer(
                        child: Transform.translate(
                          offset: Offset(
                            cos(p.angle * pi / 180) *
                                context.ui(p.distance * v),
                            sin(p.angle * pi / 180) *
                                    context.ui(p.distance * v) -
                                context.ui(6) * v,
                          ),
                          child: Transform.rotate(
                            angle: p.spin * v * pi / 180,
                            child: Opacity(
                              opacity: v < 0.6 ? 1 : (1 - v) / 0.4,
                              child: Transform.scale(
                                scale: v < 0.25 ? v / 0.25 : 1 - 0.3 * v,
                                child: Icon(
                                  MdiIcons.heart,
                                  size: context.ui(p.size.toDouble()),
                                  color: colors.lucky,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  Transform.scale(
                    scale: running ? _pop.transform(_burst.value) : 1,
                    child: Icon(
                      liked ? MdiIcons.heart : MdiIcons.heartOutline,
                      size: context.ui(widget.size),
                      color: liked ? colors.lucky : colors.muted,
                    ),
                  ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}
