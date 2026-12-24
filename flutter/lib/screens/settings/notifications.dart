import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/settings.dart';
import '../../state/toggles.dart';
import '../../theme/theme.dart';
import '../../widgets/field_error.dart';
import '../../widgets/settings_page.dart';
import '../../widgets/toggle_row.dart';

class NotificationsScreen extends ConsumerWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(notificationsProvider);
    final notifier = ref.read(notificationsProvider.notifier);
    final value = saved.value;
    return SettingsPage(
      title: 'Notifications',
      status: saved.pageStatus,
      onRetry: notifier.reload,
      onClose: notifier.clearError,
      children: [
        if (value != null) ...[
          SettingsCard(
            children: [
              for (final key in NotificationKey.values)
                ToggleRow(
                  label: key.label,
                  value: value[key]!,
                  onChanged: (on) => notifier.toggle(key, on),
                ),
            ],
          ),
          Text(
            'BamBoo shows these as banners while the app is open, and when you '
            'come back to it. It sends no phone notifications.',
            style: context.metrics.caption.copyWith(
              color: context.colors.muted,
            ),
          ),
          if (saved.error case final error?) FieldError(error),
        ],
      ],
    );
  }
}
