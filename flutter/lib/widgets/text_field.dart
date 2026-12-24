import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../logic/text.dart';
import '../theme/theme.dart';
import 'field_error.dart';

// Like LengthLimitingTextInputFormatter, but counting what the backend counts.
class RuneLimit extends TextInputFormatter {
  const RuneLimit(this.max);

  final int max;

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    if (newValue.text.runes.length <= max) return newValue;
    // A full field keeps its text, instead of losing its end to a typed character.
    if (oldValue.text.runes.length == max) return oldValue;
    final text = limitRunes(newValue.text, max);
    return TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }
}

// Labelled input with an inline error; the border shows focus.
class BambooTextField extends StatelessWidget {
  const BambooTextField({
    super.key,
    required this.label,
    this.controller,
    this.onChanged,
    this.placeholder,
    this.maxLength,
    this.keyboardType,
    this.textCapitalization = TextCapitalization.sentences,
    this.autofillHints,
    this.obscureText = false,
    this.multiline = false,
    this.readOnly = false,
    this.showLabel = true,
    this.error,
  });

  final String label;
  final TextEditingController? controller;
  final ValueChanged<String>? onChanged;
  final String? placeholder;
  final int? maxLength;
  final TextInputType? keyboardType;
  final TextCapitalization textCapitalization;
  final Iterable<String>? autofillHints;
  final bool obscureText;
  final bool multiline;
  final bool readOnly;
  // Off where a heading already says it; screen readers still get the label.
  final bool showLabel;
  final String? error;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    OutlineInputBorder border(Color color) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(
        multiline ? context.ui(Radii.bubble) : Radii.pill,
      ),
      borderSide: BorderSide(color: color),
    );
    final idle = error == null ? colors.borderStrong : colors.danger;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s1),
      children: [
        // The input carries the label for screen readers.
        if (showLabel)
          ExcludeSemantics(
            child: Text(
              label,
              style: metrics.label.copyWith(color: colors.ink),
            ),
          ),
        Semantics(
          label: label,
          child: TextField(
            controller: controller,
            readOnly: readOnly,
            onChanged: onChanged,
            keyboardType:
                keyboardType ?? (multiline ? TextInputType.multiline : null),
            textCapitalization: textCapitalization,
            autofillHints: autofillHints,
            obscureText: obscureText,
            autocorrect: keyboardType != TextInputType.emailAddress,
            minLines: multiline ? 4 : 1,
            maxLines: multiline ? null : 1,
            inputFormatters: [if (maxLength != null) RuneLimit(maxLength!)],
            style: metrics.body.copyWith(
              color: readOnly ? colors.muted : colors.ink,
            ),
            decoration: InputDecoration(
              hintText: placeholder,
              hintStyle: metrics.body.copyWith(color: colors.muted),
              filled: true,
              fillColor: colors.background,
              isDense: true,
              constraints: BoxConstraints(
                minHeight: max(context.ui(44), minTouchTarget),
              ),
              contentPadding: EdgeInsets.symmetric(
                horizontal: context.ui(Spacing.s4),
                vertical: context.ui(Spacing.s3),
              ),
              enabledBorder: border(idle),
              focusedBorder: border(
                error == null ? colors.primary : colors.danger,
              ),
            ),
          ),
        ),
        if (error != null) FieldError(error!),
      ],
    );
  }
}
