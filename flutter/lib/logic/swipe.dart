import 'dart:math';
import 'dart:ui' show Offset;

import 'tiers.dart';

// Same values as expo/src/components/SwipeCard.tsx.
const commitRatio = 0.3;
const commitVelocity = 800.0;
// Pack look: each level down sits lower, smaller and a little fainter.
const levelOffset = 12.0;
const levelShrink = 0.05;
// Room the deck keeps below the pack for the two peeking levels.
const packPeek = levelOffset * 2 + 4;

// What a released drag does; null springs back. `span` is the card area's width.
// The dominant axis decides, so a diagonal drag is never both a like and a super-like.
SwipeDirection? swipeDecision(Offset drag, Offset velocity, double span) {
  final upward = -drag.dy > drag.dx.abs();
  if (upward &&
      (-drag.dy > span * commitRatio || -velocity.dy > commitVelocity)) {
    return SwipeDirection.superlike;
  }
  final far = drag.dx.abs() > span * commitRatio;
  final fast = velocity.dx.abs() > commitVelocity;
  if (!far && !fast) return null;
  return (far ? drag.dx : velocity.dx) > 0
      ? SwipeDirection.like
      : SwipeDirection.pass;
}

// 0..1: how far a drag is toward a direction. Upward drag counts against like and pass,
// so only one stamp and button light up at a time.
double swipeProgress(SwipeDirection direction, Offset drag, double span) {
  final up = max(0.0, -drag.dy);
  final distance = switch (direction) {
    SwipeDirection.like => drag.dx - up,
    SwipeDirection.pass => -drag.dx - up,
    SwipeDirection.superlike => -drag.dy - drag.dx.abs(),
  };
  return (distance / (span * commitRatio)).clamp(0.0, 1.0);
}

// How far the cards behind have stepped forward.
double packLift(Offset drag, double span) =>
    min(1, drag.distance / (span * commitRatio));

// Opacity of a card `depth` levels down; the third is a hidden spare.
double packOpacity(double depth) => depth <= 1
    ? 1
    : depth <= 2
    ? 1 - 0.15 * (depth - 1)
    : max(0, 0.85 * (3 - depth));
