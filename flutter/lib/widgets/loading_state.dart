import 'dart:ui' show SemanticsRole;

import 'package:flutter/material.dart';

import '../theme/theme.dart';

class LoadingState extends StatelessWidget {
  const LoadingState({super.key, this.label});

  final String? label;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      excludeSemantics: true,
      role: SemanticsRole.loadingSpinner,
      label: label ?? 'Loading',
      child: Center(
        child: Padding(
          padding: EdgeInsets.all(context.ui(Spacing.s7)),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            spacing: context.ui(Spacing.s3),
            children: [
              CircularProgressIndicator(color: context.colors.primary),
              if (label != null)
                Text(
                  label!,
                  textAlign: TextAlign.center,
                  style: context.metrics.bodyLeading.copyWith(
                    color: context.colors.muted,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
