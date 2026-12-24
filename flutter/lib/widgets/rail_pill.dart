import 'package:flutter/material.dart';

import '../theme/theme.dart';

// A round panel over the media for a reel's right-hand buttons: readable on any photo.
class RailPill extends StatelessWidget {
  const RailPill({super.key, required this.children});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minWidth: 52, minHeight: 52),
    padding: EdgeInsets.all(context.ui(Spacing.s2)),
    decoration: BoxDecoration(
      color: context.colors.cardOverlay,
      borderRadius: BorderRadius.circular(Radii.pill),
    ),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: context.ui(Spacing.s1),
      children: children,
    ),
  );
}
