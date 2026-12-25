// The math of the bundles flying into the counter, as expo/src/bambooFlight.ts.
import 'dart:math';
import 'dart:ui' show Offset;

// Quadratic Bezier from a to b. `lift` pushes the control point up, `side` sideways,
// so each bundle bursts out on its own curve before it homes in on the counter.
Offset arcPoint(Offset a, Offset b, double t, double lift, double side) {
  final control = Offset((a.dx + b.dx) / 2 + side, min(a.dy, b.dy) - lift);
  final u = 1 - t;
  return a * (u * u) + control * (2 * u * t) + b * (t * t);
}

// The number the counter shows once `arrived` of `total` bundles have landed.
int countUpValue(int from, int to, int arrived, int total) {
  if (total <= 0 || arrived >= total) return to;
  if (arrived <= 0) return from;
  return from + ((to - from) * arrived / total).round();
}

// Deterministic spread in [-1, 1] for bundle `index` of `total`.
double spreadFor(int index, int total) =>
    total <= 1 ? 0 : index / (total - 1) * 2 - 1;

// Sprites for a credit of `amount`: 8 for the daily 5, growing slowly, never more than 16.
int bundleCount(int amount) =>
    amount <= 5 ? 8 : min(16, 8 + (log(amount / 5) / ln2).ceil());
