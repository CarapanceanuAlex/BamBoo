import 'package:flutter/material.dart';

import '../theme/theme.dart';

// A round panel over the media for a reel's right-hand buttons: readable on any photo.
class RailPill extends StatelessWidget {
  const RailPill({super.key, required this.children, this.tight = false});

  final bool tight;

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    constraints: BoxConstraints(
      minWidth: 52,
      minHeight: tight ? minTouchTarget : 52,
    ),
    padding: EdgeInsets.symmetric(
      horizontal: context.ui(Spacing.s2),
      vertical: context.ui(tight ? Spacing.s1 : Spacing.s2),
    ),
    decoration: BoxDecoration(
      color: context.colors.cardOverlay,
      borderRadius: BorderRadius.circular(Radii.pill),
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: tight ? 0 : context.ui(Spacing.s1),
      children: children,
    ),
  );
}
