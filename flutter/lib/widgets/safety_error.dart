import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/matches.dart';
import '../theme/theme.dart';
import 'field_error.dart';
import 'pressable.dart';

// A failed block or unmatch, shown until tapped away.
class SafetyError extends ConsumerWidget {
  const SafetyError({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final error = ref.watch(matchesProvider.select((m) => m.safetyError));
    if (error == null) return const SizedBox.shrink();
    return Padding(
      padding: EdgeInsets.only(top: context.ui(Spacing.s2)),
      child: Pressable(
        label: '$error Dismiss error',
        onTap: ref.read(matchesProvider.notifier).dismissSafetyError,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: minTouchTarget),
          child: Center(heightFactor: 1, child: FieldError(error)),
        ),
      ),
    );
  }
}
