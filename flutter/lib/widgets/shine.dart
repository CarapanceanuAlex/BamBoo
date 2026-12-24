import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'ticking.dart';

// Position as a fraction of the button, size in px; `outside` ones sit on the page.
typedef _Spark = ({double x, double y, double size, int delayMs, bool outside});

const _sparks = <_Spark>[
  (x: 0.06, y: -0.18, size: 12, delayMs: 0, outside: true),
  (x: 0.30, y: 0.18, size: 9, delayMs: 700, outside: false),
  (x: 0.58, y: -0.22, size: 14, delayMs: 350, outside: true),
  (x: 0.82, y: 0.22, size: 10, delayMs: 1100, outside: false),
  (x: 0.94, y: -0.10, size: 11, delayMs: 1500, outside: true),
  (x: 0.16, y: 0.70, size: 8, delayMs: 1800, outside: false),
  (x: 0.72, y: 0.96, size: 12, delayMs: 900, outside: true),
];

const _sparkMs = 1400;
const _sweepMs = 900;
const _sweepEveryMs = 2700;

// A light sweep across a purchase button and sparkles twinkling around it. Fills its parent.
class Shine extends StatelessWidget {
  const Shine({super.key, this.compact = false});

  // For the small round nav button: fewer sparkles, all inside.
  final bool compact;

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return const SizedBox.shrink();
    final colors = context.colors;
    return IgnorePointer(
      child: ExcludeSemantics(
        child: LayoutBuilder(
          builder: (context, box) => Elapsed(
            builder: (context, elapsed) {
              final ms = elapsed.inMilliseconds;
              final sweep = Curves.easeInOutQuad.transform(
                min(1, (ms % _sweepEveryMs) / _sweepMs),
              );
              return Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned.fill(
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(Radii.pill),
                      child: Stack(
                        children: [
                          Positioned(
                            top: 0,
                            bottom: 0,
                            left: box.maxWidth * (sweep * 1.6 - 0.5),
                            width: box.maxWidth * 0.28,
                            child: Transform(
                              alignment: Alignment.center,
                              transform: Matrix4.skewX(-20 * pi / 180),
                              child: ColoredBox(
                                color: colors.lanternGlyph.withValues(
                                  alpha: 0.35,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  for (final spark in _sparks)
                    if (ms >= spark.delayMs && !(compact && spark.outside))
                      _sparkle(context, box.biggest, spark, ms),
                ],
              );
            },
          ),
        ),
      ),
    );
  }

  // Twinkle: grow, spin and drift up a little, then vanish.
  Widget _sparkle(BuildContext context, Size size, _Spark spark, int ms) {
    final t = Curves.easeInOutQuad.transform(
      (ms - spark.delayMs) % _sparkMs / _sparkMs,
    );
    final pop = max(0.0, sin(t * pi));
    return Positioned(
      left: size.width * spark.x,
      top: size.height * spark.y,
      child: Opacity(
        opacity: pop,
        child: Transform.translate(
          offset: Offset(0, -8 * t),
          child: Transform.scale(
            scale: 0.3 + 0.9 * pop,
            child: Transform.rotate(
              angle: t * pi / 2,
              child: Icon(
                MdiIcons.starFourPoints,
                size: context.ui(spark.size),
                // On the gold button a cream glint; on the page around it, gold.
                color: spark.outside
                    ? context.colors.gold
                    : context.colors.lanternGlyph,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
