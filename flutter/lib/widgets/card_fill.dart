import 'package:flutter/material.dart';

// A column that fills a deck card: its Expanded child takes the free space, and whatever
// cannot fit at large sizes is cut off at the bottom instead of overflowing.
class CardFill extends StatelessWidget {
  const CardFill({
    super.key,
    required this.children,
    this.spacing = 0,
    this.scrolls = false,
  });

  final List<Widget> children;
  final double spacing;
  // For a full page: what does not fit can be scrolled to instead.
  final bool scrolls;

  @override
  Widget build(BuildContext context) => CustomScrollView(
    physics: scrolls ? null : const NeverScrollableScrollPhysics(),
    slivers: [
      SliverFillRemaining(
        hasScrollBody: false,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: spacing,
          children: children,
        ),
      ),
    ],
  );
}
