import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'pressable.dart';

// A line of text in the primary color with a full-size touch target.
class TextLink extends StatelessWidget {
  const TextLink({
    super.key,
    required this.text,
    required this.style,
    required this.onTap,
    this.label,
    this.link = false,
    this.padding = EdgeInsets.zero,
    this.color,
  });

  final String text;
  // Its color is set here.
  final TextStyle style;
  // Null disables it.
  final VoidCallback? onTap;
  // For screen readers, when the text alone is not enough.
  final String? label;
  final bool link;
  final EdgeInsetsGeometry padding;
  // Instead of the primary color.
  final Color? color;

  @override
  Widget build(BuildContext context) => Pressable(
    label: label ?? text,
    link: link,
    onTap: onTap,
    child: Container(
      constraints: const BoxConstraints(
        minWidth: minTouchTarget,
        minHeight: minTouchTarget,
      ),
      padding: padding,
      child: Center(
        widthFactor: 1,
        heightFactor: 1,
        child: Text(
          text,
          style: style.copyWith(
            color: color ?? context.colors.primary,
            decorationColor: color ?? context.colors.primary,
          ),
        ),
      ),
    ),
  );
}
