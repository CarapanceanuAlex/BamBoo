import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'empty_state.dart';

class ErrorState extends StatelessWidget {
  const ErrorState({
    super.key,
    required this.message,
    this.title = 'Something went wrong',
    this.onRetry,
    this.action,
    this.emoji,
  });

  final String message;
  final String title;
  final VoidCallback? onRetry;
  // A custom action wins over the generic retry.
  final StateAction? action;
  final String? emoji;

  @override
  Widget build(BuildContext context) {
    return StateBody(
      title: title,
      titleColor: context.colors.danger,
      message: message,
      emoji: emoji,
      alert: true,
      action:
          action ??
          (onRetry == null ? null : (label: 'Try again', onPressed: onRetry!)),
    );
  }
}
