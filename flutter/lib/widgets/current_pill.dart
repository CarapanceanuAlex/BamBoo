import 'package:flutter/material.dart';

import '../theme/theme.dart';

// Marks the plan the user is on.
class CurrentPill extends StatelessWidget {
  const CurrentPill({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.symmetric(
      horizontal: context.ui(Spacing.s2),
      vertical: 2,
    ),
    decoration: BoxDecoration(
      color: context.colors.primary,
      borderRadius: BorderRadius.circular(Radii.pill),
    ),
    child: Text(
      'Current',
      style: context.metrics.meta.copyWith(color: context.colors.onPrimary),
    ),
  );
}
