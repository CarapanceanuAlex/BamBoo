import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'decor.dart';

// Opaque scene for pushed screens: covers the screen underneath once on top.
class PushedScene extends StatelessWidget {
  const PushedScene({
    super.key,
    required this.child,
    this.padTop = true,
    this.dimmed = false,
  });

  final Widget child;
  // Off for scrolling pages, which pad their content so it runs under the faded top strip.
  final bool padTop;
  // Washes the backdrop out, for the chat.
  final bool dimmed;

  @override
  Widget build(BuildContext context) {
    return ColoredBox(
      color: context.colors.background,
      child: Stack(
        children: [
          const Positioned.fill(child: SumiBackdrop()),
          if (dimmed)
            Positioned.fill(
              child: ColoredBox(
                color: context.colors.background.withValues(alpha: 0.75),
              ),
            ),
          Positioned.fill(
            child: Padding(
              padding: EdgeInsets.only(top: padTop ? sceneTop(context) : 0),
              child: child,
            ),
          ),
          const Positioned(top: 0, left: 0, right: 0, child: TopFade()),
          const Positioned(top: 0, left: 0, right: 0, child: BambooCanopy()),
        ],
      ),
    );
  }
}
