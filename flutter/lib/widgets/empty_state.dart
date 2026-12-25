import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'button.dart';
import 'decor.dart';

typedef StateAction = ({String label, VoidCallback onPressed});

// Borderless: the message sits straight on the backdrop.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.title,
    required this.message,
    this.glyph,
    this.emoji,
    this.action,
  });

  final String title;
  final String message;
  final String? glyph;
  // A custom panda emoji shown above the title, in place of the ink seal.
  final String? emoji;
  final StateAction? action;

  @override
  Widget build(BuildContext context) {
    return StateBody(
      title: title,
      titleColor: context.colors.primary,
      message: message,
      emoji: emoji,
      seal: glyph == null ? null : InkSeal(glyph: glyph!),
      action: action,
    );
  }
}

// The layout EmptyState and ErrorState share.
class StateBody extends StatelessWidget {
  const StateBody({
    super.key,
    required this.title,
    required this.titleColor,
    required this.message,
    this.emoji,
    this.seal,
    this.action,
    this.alert = false,
  });

  final String title;
  final Color titleColor;
  final String message;
  final String? emoji;
  final Widget? seal;
  final StateAction? action;
  final bool alert;

  @override
  Widget build(BuildContext context) {
    final metrics = context.metrics;
    return Padding(
      padding: EdgeInsets.all(context.ui(Spacing.s7)),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (emoji != null || seal != null)
            Padding(
              padding: EdgeInsets.only(bottom: context.ui(Spacing.s3)),
              child: emoji == null
                  ? seal
                  : Image.asset(
                      'emojis/$emoji.png',
                      package: assetsPackage,
                      width: context.ui(72),
                      height: context.ui(72),
                      excludeFromSemantics: true,
                    ),
            ),
          Semantics(
            header: !alert,
            liveRegion: alert,
            child: Text(
              title,
              textAlign: TextAlign.center,
              style: metrics.heading.copyWith(color: titleColor),
            ),
          ),
          SizedBox(height: context.ui(Spacing.s2)),
          Text(
            message,
            textAlign: TextAlign.center,
            style: metrics.bodyLeading.copyWith(color: context.colors.muted),
          ),
          if (action != null)
            Padding(
              padding: EdgeInsets.only(top: context.ui(Spacing.s5)),
              child: Button(label: action!.label, onPressed: action!.onPressed),
            ),
        ],
      ),
    );
  }
}
