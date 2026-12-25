import 'package:flutter/material.dart';

import '../logic/emojis.dart';
import '../theme/theme.dart';
import 'decor.dart';
import 'pressable.dart';

class EmojiTray extends StatelessWidget {
  const EmojiTray({super.key, required this.onPick});

  final ValueChanged<String> onPick;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: EdgeInsets.symmetric(
      horizontal: Spacing.gutter,
      vertical: context.ui(Spacing.s3),
    ),
    decoration: BoxDecoration(
      border: Border(bottom: BorderSide(color: context.colors.border)),
    ),
    child: Wrap(
      spacing: context.ui(Spacing.s2),
      runSpacing: context.ui(Spacing.s2),
      children: [
        for (final name in emojiNames)
          Pressable(
            label: 'Insert $name emoji',
            onTap: () => onPick(name),
            child: SizedBox.square(
              dimension: minTouchTarget,
              child: Center(
                child: Image.asset(
                  'emojis/$name.png',
                  package: assetsPackage,
                  width: 40,
                  height: 40,
                ),
              ),
            ),
          ),
      ],
    ),
  );
}
