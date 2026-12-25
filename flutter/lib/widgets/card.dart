import 'package:flutter/material.dart';

import '../theme/theme.dart';

class BambooCard extends StatelessWidget {
  const BambooCard({super.key, required this.child, this.padding, this.shadow});

  final Widget child;
  // Replaces the default padding; the border and fill stay.
  final EdgeInsetsGeometry? padding;
  final BoxShadow? shadow;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding ?? EdgeInsets.all(context.ui(Spacing.s7)),
      decoration: BoxDecoration(
        color: context.colors.card,
        border: Border.all(color: context.colors.primary, width: 2),
        borderRadius: BorderRadius.circular(Radii.card),
        boxShadow: [?shadow],
      ),
      child: child,
    );
  }
}
