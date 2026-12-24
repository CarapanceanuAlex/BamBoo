import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

// A tappable row with an icon and a chevron, for lists of settings.
class MenuRow extends StatelessWidget {
  const MenuRow({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
    this.danger = false,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final size = context.ui(22);
    return Pressable(
      label: label,
      onTap: onTap,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          minHeight: max(context.ui(48), minTouchTarget),
        ),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            Icon(
              icon,
              size: size,
              color: danger ? colors.danger : colors.primary,
            ),
            Expanded(
              child: Text(
                label,
                style: context.metrics.button.copyWith(
                  color: danger ? colors.danger : colors.ink,
                ),
              ),
            ),
            Icon(MdiIcons.chevronRight, size: size, color: colors.muted),
          ],
        ),
      ),
    );
  }
}
