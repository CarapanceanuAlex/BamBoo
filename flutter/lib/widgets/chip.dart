import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'pressable.dart';

enum ChipRole { radio, checkbox }

class BambooChip extends StatelessWidget {
  const BambooChip({
    super.key,
    required this.label,
    required this.selected,
    required this.onPressed,
    required this.role,
    this.icon,
    this.disabled = false,
    this.semanticLabel,
    this.fill = false,
  });

  final String label;
  final bool selected;
  final VoidCallback onPressed;
  final ChipRole role;
  final IconData? icon;
  final bool disabled;
  final String? semanticLabel;
  // For equal-width chips in a row: tighter padding so labels fit at 360px.
  final bool fill;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final foreground = selected ? colors.onPrimary : colors.primary;
    final radius = BorderRadius.circular(Radii.pill);
    return Opacity(
      opacity: disabled ? 0.4 : 1,
      child: Pressable(
        label: semanticLabel ?? label,
        onTap: disabled ? null : onPressed,
        borderRadius: radius,
        checked: selected,
        radio: role == ChipRole.radio,
        child: Container(
          constraints: const BoxConstraints(minHeight: minTouchTarget),
          padding: EdgeInsets.symmetric(
            horizontal: context.ui(fill ? Spacing.s2 : Spacing.s4),
          ),
          decoration: BoxDecoration(
            color: selected ? colors.primary : colors.card,
            border: Border.all(color: colors.primary, width: 2),
            borderRadius: radius,
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            mainAxisAlignment: MainAxisAlignment.center,
            spacing: context.ui(Spacing.s1),
            children: [
              if (icon != null)
                Icon(icon, size: context.ui(16), color: foreground),
              Flexible(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: context.metrics.label.copyWith(color: foreground),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
