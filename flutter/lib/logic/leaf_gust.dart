// The leaf gust, as expo/src/leafGust.ts: a fast swipe anywhere blows leaves across the screen.
import 'dart:math';

enum GustDirection {
  left,
  right,
  up,
  down;

  bool get horizontal => this == left || this == right;
}

typedef TouchSample = ({double x, double y, Duration t});

// A swipe counts when it travelled this far in total and moved this fast (px/s) at the end.
const gustMinDistance = 60.0;
const gustMinSpeed = 900.0;
// Speed is read over the last part, so a slow drag ending in a flick still counts.
const _speedWindow = Duration(milliseconds: 100);

// Direction of a fast swipe from its samples (oldest first), or null for taps and slow drags.
GustDirection? readGust(List<TouchSample> samples) {
  if (samples.length < 2) return null;
  final first = samples.first;
  final last = samples.last;
  final dx = last.x - first.x;
  final dy = last.y - first.y;
  if (sqrt(dx * dx + dy * dy) < gustMinDistance) return null;
  final from = samples
      .take(samples.length - 1)
      .firstWhere((s) => s.t >= last.t - _speedWindow, orElse: () => first);
  final seconds = (last.t - from.t).inMicroseconds / 1e6;
  if (seconds <= 0) return null;
  final x = last.x - from.x;
  final y = last.y - from.y;
  if (sqrt(x * x + y * y) / seconds < gustMinSpeed) return null;
  if (dx.abs() >= dy.abs()) {
    return dx < 0 ? GustDirection.left : GustDirection.right;
  }
  return dy < 0 ? GustDirection.up : GustDirection.down;
}

typedef LeafSpec = ({
  double size,
  double fromX,
  double fromY,
  double toX,
  double toY,
  // Side-to-side flutter across the path: amplitude in px and number of half waves.
  double sway,
  int waves,
  // Degrees.
  double startAngle,
  double spin,
  // Milliseconds.
  int delay,
  int duration,
});

const gustLeafCount = 12;
const gustMaxMs = 1600;

// Leaves blow the way the finger moved, covering a third to two thirds of the screen.
List<LeafSpec> gustLeaves(
  GustDirection direction,
  double width,
  double height, {
  int count = gustLeafCount,
  double Function()? random,
}) {
  final next = random ?? Random().nextDouble;
  double between(double a, double b) => a + (b - a) * next();
  final horizontal = direction.horizontal;
  final sign = direction == GustDirection.left || direction == GustDirection.up
      ? -1
      : 1;
  final across = horizontal ? width : height;
  final side = horizontal ? height : width;
  return List.generate(count, (_) {
    // Mostly small leaves with a few big ones.
    final size = (14 + pow(next(), 1.8) * 58).roundToDouble();
    final lane = between(-0.05, 1.05) * side - size / 2;
    final start = sign > 0 ? -size - between(0, 40) : across + between(0, 40);
    final end = start + sign * (between(0.35, 0.65) * across + size);
    final drift = between(-0.15, 0.15) * side;
    final delay = between(0, 250).round();
    final duration = between(900, gustMaxMs - 250).round();
    return (
      size: size,
      fromX: horizontal ? start : lane,
      fromY: horizontal ? lane : start,
      toX: horizontal ? end : lane + drift,
      toY: horizontal ? lane + drift : end,
      sway: between(10, 40),
      waves: between(1, 4).round(),
      startAngle: between(0, 360),
      spin: between(180, 720) * (next() < 0.5 ? -1 : 1),
      delay: delay,
      duration: min(duration, gustMaxMs - delay),
    );
  });
}
