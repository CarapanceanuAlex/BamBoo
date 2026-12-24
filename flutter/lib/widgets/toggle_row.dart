import 'package:flutter/material.dart';

import '../theme/theme.dart';

class ToggleRow extends StatelessWidget {
  const ToggleRow({
    super.key,
    required this.label,
    required this.value,
    required this.onChanged,
    this.description,
  });

  final String label;
  final String? description;
  final bool value;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    // One switch for screen readers, named by the text next to it.
    return MergeSemantics(
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: minTouchTarget),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: metrics.button.copyWith(color: colors.ink),
                  ),
                  if (description case final description?)
                    Text(
                      description,
                      style: metrics.caption.copyWith(color: colors.muted),
                    ),
                ],
              ),
            ),
            Switch(
              value: value,
              onChanged: onChanged,
              // The thumb contrasts with its track in both palettes.
              thumbColor: WidgetStatePropertyAll(
                value ? colors.onPrimary : colors.muted,
              ),
              trackColor: WidgetStatePropertyAll(
                value ? colors.primary : colors.border,
              ),
              trackOutlineColor: const WidgetStatePropertyAll(
                Colors.transparent,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
