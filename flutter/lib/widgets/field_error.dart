import 'package:flutter/material.dart';

import '../theme/theme.dart';

// Inline error text; a live region so screen readers announce it.
class FieldError extends StatelessWidget {
  const FieldError(this.message, {super.key});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Text(
        message,
        style: context.metrics.caption.copyWith(color: context.colors.danger),
      ),
    );
  }
}
