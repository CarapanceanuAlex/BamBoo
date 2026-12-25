import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../models/settings.dart';
import '../../router.dart';
import '../../state/toggles.dart';
import '../../theme/icons.dart';
import '../../theme/theme.dart';
import '../../widgets/card.dart';
import '../../widgets/field_error.dart';
import '../../widgets/menu_row.dart';
import '../../widgets/settings_page.dart';
import '../../widgets/toggle_row.dart';

class PrivacyScreen extends ConsumerWidget {
  const PrivacyScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final saved = ref.watch(privacyProvider);
    final notifier = ref.read(privacyProvider.notifier);
    final value = saved.value;
    return SettingsPage(
      title: 'Privacy & safety',
      status: saved.pageStatus,
      onRetry: notifier.reload,
      onClose: notifier.clearError,
      children: [
        if (value != null) ...[
          SettingsCard(
            children: [
              for (final key in PrivacyKey.values)
                ToggleRow(
                  label: key.label,
                  description: key.description,
                  value: value[key]!,
                  onChanged: (on) => notifier.toggle(key, on),
                ),
            ],
          ),
          if (saved.error case final error?) FieldError(error),
          BambooCard(
            padding: EdgeInsets.symmetric(
              horizontal: context.ui(17),
              vertical: context.ui(Spacing.s2),
            ),
            child: MenuRow(
              icon: MdiIcons.accountCancelOutline,
              label: 'Blocked users',
              onTap: () => context.push(Routes.blocked),
            ),
          ),
        ],
      ],
    );
  }
}
