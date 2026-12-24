import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';

// A rounded search box with a magnifier.
class SearchPill extends StatelessWidget {
  const SearchPill({
    super.key,
    required this.label,
    required this.hint,
    required this.controller,
    required this.onChanged,
    this.inputFormatters,
    this.color,
    this.borderWidth = 1,
    this.trailing,
  });

  final String label;
  final String hint;
  final TextEditingController controller;
  final ValueChanged<String> onChanged;
  final List<TextInputFormatter>? inputFormatters;
  final Color? color;
  final double borderWidth;
  // At the right end, e.g. a clear button.
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final style = context.metrics.button.copyWith(
      color: colors.ink,
      fontWeight: FontWeight.w400,
    );
    return Container(
      constraints: const BoxConstraints(minHeight: minTouchTarget),
      padding: EdgeInsets.only(
        left: context.ui(Spacing.s4),
        right: trailing == null ? context.ui(Spacing.s4) : 0,
      ),
      decoration: BoxDecoration(
        color: color,
        border: Border.all(color: colors.borderStrong, width: borderWidth),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: Row(
        spacing: context.ui(Spacing.s2),
        children: [
          Icon(MdiIcons.magnify, size: context.ui(20), color: colors.muted),
          Expanded(
            child: Semantics(
              label: label,
              child: TextField(
                controller: controller,
                onChanged: onChanged,
                autocorrect: false,
                textInputAction: TextInputAction.search,
                inputFormatters: inputFormatters,
                style: style,
                decoration: InputDecoration.collapsed(
                  hintText: hint,
                  hintStyle: style.copyWith(color: colors.muted),
                ),
              ),
            ),
          ),
          ?trailing,
        ],
      ),
    );
  }
}
