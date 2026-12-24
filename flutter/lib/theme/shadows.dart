import 'package:flutter/material.dart';

// The shadow table in docs/design-system.md; the caller picks the palette color.
enum Shadows {
  frame(10, 17, 0.18),
  seal(2, 3, 0.18),
  section(5, 9, 0.10),
  tab(-4, 12, 0.12),
  swipe(3, 10, 0.25);

  const Shadows(this.y, this.blur, this.opacity);

  final double y;
  final double blur;
  final double opacity;

  BoxShadow of(Color color) => BoxShadow(
    color: color.withValues(alpha: opacity),
    offset: Offset(0, y),
    blurRadius: blur,
  );
}
