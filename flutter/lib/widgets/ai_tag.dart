import 'package:flutter/material.dart';

import '../theme/theme.dart';

// Marks pandas answered by the chat model, so it is clear who is real.
class AiTag extends StatelessWidget {
  const AiTag({super.key});

  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.symmetric(
      horizontal: context.ui(Spacing.s2),
      vertical: 1,
    ),
    decoration: BoxDecoration(
      border: Border.all(color: context.colors.primary),
      borderRadius: BorderRadius.circular(Radii.pill),
    ),
    child: Text(
      'AI',
      style: context.metrics.meta.copyWith(color: context.colors.primary),
    ),
  );
}
