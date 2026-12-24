import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'pressable.dart';
import 'shine.dart';

// gold is for paid-plan actions; danger for destructive ones.
enum ButtonVariant { primary, secondary, gold, danger }

class Button extends StatelessWidget {
  const Button({
    super.key,
    required this.label,
    required this.onPressed,
    this.variant = ButtonVariant.primary,
    this.icon,
    this.disabled = false,
    this.loading = false,
    this.semanticLabel,
    this.compact = false,
    this.small = false,
    this.inline = false,
    this.shiny = false,
    this.leading,
  });

  final String label;
  final VoidCallback onPressed;
  final ButtonVariant variant;
  final IconData? icon;
  final bool disabled;
  final bool loading;
  // Read by screen readers instead of label, when the label alone says too little.
  final String? semanticLabel;
  // For buttons sharing a row: no side padding, and the label shrinks rather than breaking a word.
  final bool compact;
  // The lower height, for actions inside a card.
  final bool small;
  // For a button beside its item: as wide as its content, at least 96.
  final bool inline;
  // Purchase buttons: a light sweep and sparkles while enabled.
  final bool shiny;
  // Art in the icon's place.
  final Widget? leading;

  Widget _fitted(Widget text) =>
      compact ? FittedBox(fit: BoxFit.scaleDown, child: text) : text;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final (fill, border, foreground) = switch (variant) {
      ButtonVariant.primary => (colors.primary, null, colors.onPrimary),
      ButtonVariant.secondary => (null, colors.primary, colors.primary),
      ButtonVariant.gold => (colors.gold, null, colors.onGold),
      ButtonVariant.danger => (null, colors.danger, colors.danger),
    };
    final radius = BorderRadius.circular(Radii.pill);
    final padding = EdgeInsets.symmetric(
      vertical: context.ui(small || inline ? Spacing.s2 : Spacing.s4),
      horizontal: context.ui(
        compact
            ? Spacing.s1
            : inline
            ? Spacing.s4
            : Spacing.s6,
      ),
    );
    final content = Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: context.ui(Spacing.s2),
      children: [
        if (loading)
          SizedBox.square(
            dimension: context.ui(20),
            child: CircularProgressIndicator(strokeWidth: 2, color: foreground),
          )
        else if (leading != null)
          leading!
        else if (icon != null)
          Icon(icon, size: context.ui(20), color: foreground),
        Flexible(
          child: _fitted(
            Text(
              label,
              textAlign: TextAlign.center,
              style: context.metrics.button.copyWith(color: foreground),
            ),
          ),
        ),
      ],
    );
    final shines = shiny && !disabled && !loading;
    return Opacity(
      opacity: disabled ? 0.5 : 1,
      child: Pressable(
        label: semanticLabel ?? label,
        onTap: disabled || loading ? null : onPressed,
        borderRadius: radius,
        child: Container(
          constraints: BoxConstraints(
            minHeight: small || inline ? minTouchTarget : 52,
            minWidth: inline ? context.ui(96) : 0,
          ),
          padding: shines ? null : padding,
          decoration: BoxDecoration(
            color: fill,
            border: border == null ? null : Border.all(color: border, width: 2),
            borderRadius: radius,
          ),
          // Under the label, and free to sparkle past the edges.
          child: shines
              ? Stack(
                  clipBehavior: Clip.none,
                  fit: StackFit.passthrough,
                  children: [
                    const Positioned.fill(child: Shine()),
                    Padding(
                      padding: padding,
                      child: Center(
                        widthFactor: 1,
                        heightFactor: 1,
                        child: content,
                      ),
                    ),
                  ],
                )
              : content,
        ),
      ),
    );
  }
}
