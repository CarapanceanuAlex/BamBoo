import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'leaf_gust.dart';

// Integer slider (drag or tap the track), as Expo draws it. The thumb always follows `value`.
class BambooSlider extends StatelessWidget {
  const BambooSlider({
    super.key,
    required this.value,
    required this.min,
    required this.max,
    required this.onChanged,
    required this.label,
  });

  final int value;
  final int min;
  final int max;
  // Null disables it.
  final ValueChanged<int>? onChanged;
  final String label;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final thumb = context.ui(28);
    final track = context.ui(6);
    final height = math.max(context.ui(44), minTouchTarget);
    final changed = onChanged;
    void step(int next) {
      final clamped = next.clamp(min, max);
      if (clamped != value) changed?.call(clamped);
    }

    return NoLeafGust(
      child: Semantics(
        slider: true,
        enabled: changed != null,
        label: label,
        value: '$value',
        increasedValue: '${math.min(value + 1, max)}',
        decreasedValue: '${math.max(value - 1, min)}',
        onIncrease: changed == null ? null : () => step(value + 1),
        onDecrease: changed == null ? null : () => step(value - 1),
        child: Opacity(
          opacity: changed == null ? 0.4 : 1,
          child: LayoutBuilder(
            builder: (context, box) {
              final span = math.max(box.maxWidth - thumb, 0.0);
              final x = max > min ? (value - min) / (max - min) * span : 0.0;
              void pick(Offset at) {
                if (span <= 0 || max <= min) return;
                final fraction = ((at.dx - thumb / 2) / span).clamp(0.0, 1.0);
                step((min + fraction * (max - min)).round());
              }

              return GestureDetector(
                behavior: HitTestBehavior.opaque,
                excludeFromSemantics: true,
                onTapUp: changed == null ? null : (d) => pick(d.localPosition),
                onHorizontalDragStart: changed == null
                    ? null
                    : (d) => pick(d.localPosition),
                onHorizontalDragUpdate: changed == null
                    ? null
                    : (d) => pick(d.localPosition),
                child: SizedBox(
                  height: height,
                  child: Stack(
                    alignment: Alignment.centerLeft,
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(track / 2),
                        child: Container(
                          height: track,
                          color: colors.border,
                          alignment: Alignment.centerLeft,
                          child: Container(
                            width: x + thumb / 2,
                            color: colors.primary,
                          ),
                        ),
                      ),
                      Positioned(
                        left: x,
                        child: Container(
                          width: thumb,
                          height: thumb,
                          decoration: BoxDecoration(
                            color: colors.primary,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: colors.shadow.withValues(alpha: 0.3),
                                offset: const Offset(0, 2),
                                blurRadius: 6,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}
