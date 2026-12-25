// The purchase burst: the bought currency rises from the bottom of the screen to the top.
import 'dart:math';

typedef RiseSpec = ({
  double size,
  double x,
  double fromY,
  double toY,
  // Side-to-side drift on the way up: amplitude in px and number of half waves.
  double sway,
  int waves,
  double startDegrees,
  double spinDegrees,
  int delayMs,
  int durationMs,
});

const burstCount = 22;
const burstMaxMs = 2600;

// Pieces spread across the width, starting just below the bottom edge and leaving past the top.
List<RiseSpec> risingPieces(
  double width,
  double height, {
  int count = burstCount,
  Random? random,
}) {
  final dice = random ?? Random();
  double between(double a, double b) => a + (b - a) * dice.nextDouble();
  return List.generate(count, (_) {
    // Mostly mid-size with a few big ones.
    final size = (22 + pow(dice.nextDouble(), 1.6) * 42).roundToDouble();
    return (
      size: size,
      x: between(0, 1) * (width - size),
      fromY: height + between(0, 40),
      toY: -size - between(0, 40),
      sway: between(8, 30),
      waves: between(1, 3).round(),
      startDegrees: between(-25, 25),
      spinDegrees: between(-60, 60),
      delayMs: between(0, 700).round(),
      durationMs: between(1300, burstMaxMs - 700).round(),
    );
  });
}
