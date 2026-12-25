import 'dart:math';

// The comments sheet opens at a base height and grows (Instagram style) up to an expanded one.
// `extra` is how far it has grown past its base height (0 to `max`).

const sheetRatio = 0.62;
const expandedRatio = 0.92;
// Past this share of the base height, or this fast (px/s), a downward drag closes the sheet.
const closeRatio = 0.25;
const closeVelocity = 800.0;

// 92% of the screen, never into the status bar, never below the base height.
double expandedHeight(
  double screenHeight,
  double topInset,
  double baseHeight, {
  double margin = 8,
}) {
  final full = min(
    (screenHeight * expandedRatio).roundToDouble(),
    screenHeight - topInset - margin,
  );
  return max(full, baseHeight);
}

// A list scrolled `delta` down: the sheet takes it first, the list only gets what is left.
({double extra, double leftover}) growOnScroll(
  double extra,
  double delta,
  double maxExtra,
) {
  final room = max(maxExtra - extra, 0.0);
  if (delta <= room) return (extra: extra + max(delta, 0), leftover: 0);
  return (extra: extra + room, leftover: delta - room);
}

// While the handle is dragged the growth follows the finger (up grows); `pull` is how far the
// sheet is dragged below its base height.
({double extra, double pull}) followDrag(
  double startExtra,
  double translationY,
  double maxExtra,
) {
  final target = startExtra - translationY;
  return (extra: min(max(target, 0), maxExtra), pull: max(-target, 0));
}

sealed class Settle {
  const Settle();
}

class SettleClose extends Settle {
  const SettleClose();
}

class SettleSnap extends Settle {
  const SettleSnap(this.extra);

  final double extra;
}

// A drag that started above the base height stops there at the most; one that started at the base
// height closes when it goes further down or is fast.
Settle settleDrag({
  required double startExtra,
  required double translationY,
  required double velocityY,
  required double base,
  required double maxExtra,
}) {
  final end = startExtra - translationY;
  if (velocityY < -closeVelocity) return SettleSnap(maxExtra);
  if (velocityY > closeVelocity) {
    return startExtra > 0 ? const SettleSnap(0) : const SettleClose();
  }
  if (startExtra == 0 && end < -base * closeRatio) return const SettleClose();
  return SettleSnap(end > maxExtra / 2 ? maxExtra : 0);
}
