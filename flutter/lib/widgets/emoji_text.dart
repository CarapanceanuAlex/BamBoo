import 'package:flutter/material.dart';

import '../logic/emojis.dart';
import 'decor.dart';

// Text with :name: tokens shown as inline emoji images, sized from the font.
class EmojiText extends StatelessWidget {
  const EmojiText(
    this.text, {
    super.key,
    required this.style,
    this.maxLines,
    this.textAlign,
  });

  final String text;
  final TextStyle style;
  // Cut with an ellipsis.
  final int? maxLines;
  final TextAlign? textAlign;

  @override
  Widget build(BuildContext context) {
    final size = (style.fontSize! * 1.3).roundToDouble();
    return Text.rich(
      TextSpan(
        children: [
          for (final part in splitEmojiTokens(text))
            part.emoji
                ? WidgetSpan(
                    alignment: PlaceholderAlignment.middle,
                    child: Image.asset(
                      'emojis/${part.value}.png',
                      package: assetsPackage,
                      width: size,
                      height: size,
                      semanticLabel: '${part.value} emoji',
                    ),
                  )
                : TextSpan(text: part.value),
        ],
      ),
      style: style,
      maxLines: maxLines,
      overflow: maxLines == null ? null : TextOverflow.ellipsis,
      textAlign: textAlign,
    );
  }
}
