// The Shop's moving decoration; all of it still under reduced motion.
import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'decor.dart';
import 'ticking.dart';

// Two soft bands drifting 80px over 14s, back and forth. Fills its parent.
class Mist extends StatelessWidget {
  const Mist({super.key});

  Widget _bands(BuildContext context, double t) {
    final band = DecoratedBox(
      decoration: BoxDecoration(
        color: context.colors.card.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
    );
    return LayoutBuilder(
      builder: (context, box) => Stack(
        children: [
          Positioned(
            top: 44,
            height: 54,
            left: box.maxWidth * -0.1 - 40 + t * 80,
            width: box.maxWidth * 0.8,
            child: band,
          ),
          Positioned(
            bottom: 18,
            height: 54,
            right: box.maxWidth * -0.1 - 40 + t * 80,
            width: box.maxWidth * 0.8,
            child: band,
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => IgnorePointer(
    child: reduceMotion(context)
        ? _bands(context, 0.5)
        : Elapsed(
            builder: (context, elapsed) {
              final phase = elapsed.inMilliseconds % 28000 / 14000;
              return _bands(
                context,
                Curves.easeInOutSine.transform(phase <= 1 ? phase : 2 - phase),
              );
            },
          ),
  );
}

// Value of a keyframe track at `ms`: from `start` through (length, target) steps.
double _track(int ms, double start, List<(int, double)> steps) {
  var from = start;
  var at = 0;
  for (final (length, to) in steps) {
    if (ms < at + length) {
      return from +
          (to - from) * Curves.easeInOutQuad.transform((ms - at) / length);
    }
    at += length;
    from = to;
  }
  return from;
}

// The "Best seller" sticker on a card's corner; it pulses and wiggles every few seconds.
class BestSellerSticker extends StatelessWidget {
  const BestSellerSticker({super.key, this.right = false});

  final bool right;

  static const _rest = 2600;

  @override
  Widget build(BuildContext context) {
    // Leans out of the card on either side.
    final tilt = right ? 12.0 : -12.0;
    final image = Image.asset(
      'best_offer.png',
      package: assetsPackage,
      width: context.ui(58),
      height: context.ui(58),
      fit: BoxFit.contain,
      semanticLabel: 'Best seller',
    );
    Widget leaning(double degrees, double scale) => Transform.rotate(
      angle: degrees * pi / 180,
      child: Transform.scale(scale: scale, child: image),
    );
    return IgnorePointer(
      child: reduceMotion(context)
          ? leaning(tilt, 1)
          : Elapsed(
              builder: (context, elapsed) {
                final ms = elapsed.inMilliseconds % (_rest + 740);
                return leaning(
                  tilt +
                      _track(ms, 0, const [
                        (_rest, 0),
                        (90, 10),
                        (120, -10),
                        (110, 7),
                        (100, -5),
                        (90, 0),
                      ]),
                  _track(ms, 1, const [
                    (_rest, 1),
                    (180, 1.18),
                    (220, 1),
                    (140, 1.1),
                    (200, 1),
                  ]),
                );
              },
            ),
    );
  }
}

// A short label whose letters pop one after another.
class WaveText extends StatelessWidget {
  const WaveText(this.text, {super.key, required this.style});

  final String text;
  final TextStyle style;

  static const _stagger = 70;
  static const _pop = 140;
  static const _rest = 1600;

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return Text(text, style: style);
    final chars = text.characters.toList();
    final cycle = (chars.length - 1) * _stagger + 3 * _pop + _rest;
    // Screen readers get the word once, not letter by letter.
    return Semantics(
      label: text,
      excludeSemantics: true,
      child: Elapsed(
        builder: (context, elapsed) {
          final ms = elapsed.inMilliseconds % cycle;
          return Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final (i, char) in chars.indexed)
                _letter(char, ms - i * _stagger),
            ],
          );
        },
      ),
    );
  }

  Widget _letter(String char, int ms) {
    final v = ms < 0 || ms >= 3 * _pop
        ? 0.0
        : _track(ms, 0, const [(_pop, 1), (_pop, -1), (_pop, 0)]);
    return Transform.translate(
      offset: Offset(0, -2 * max(v, 0)),
      child: Transform.scale(
        scale: 1 + 0.35 * v.abs(),
        child: Transform.rotate(
          angle: v * 12 * pi / 180,
          child: Text(char, style: style),
        ),
      ),
    );
  }
}
