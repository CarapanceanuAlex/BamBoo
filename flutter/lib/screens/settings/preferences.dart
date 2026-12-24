import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../logic/filters.dart';
import '../../models/preferences.dart';
import '../../state/preferences.dart';
import '../../widgets/button.dart';
import '../../widgets/field_error.dart';
import '../../widgets/leave.dart';
import '../../widgets/preferences_fields.dart';
import '../../widgets/settings_page.dart';

class PreferencesScreen extends ConsumerStatefulWidget {
  const PreferencesScreen({super.key});

  @override
  ConsumerState<PreferencesScreen> createState() => _PreferencesScreenState();
}

class _PreferencesScreenState extends ConsumerState<PreferencesScreen> {
  // Null until the first edit; edits stay here until Save.
  DiscoveryPreferences? _draft;
  bool _saving = false;
  String _error = '';

  Future<void> _save(DiscoveryPreferences draft) async {
    if (_saving) return;
    setState(() {
      _saving = true;
      _error = '';
    });
    final error = await ref.read(discoveryProvider.notifier).save(draft);
    if (!mounted) return;
    setState(() {
      _saving = false;
      _error = error ?? '';
    });
    if (error != null) return;
    afterRebuild(context, () => popOrAccount(context));
  }

  @override
  Widget build(BuildContext context) {
    final saved = ref.watch(discoveryProvider);
    final value = saved.value;
    final draft = _draft ?? value;
    return SettingsPage(
      title: 'Discovery',
      busy: _saving,
      status: saved.pageStatus,
      onRetry: ref.read(discoveryProvider.notifier).reload,
      children: [
        if (draft != null) ...[
          PreferencesFields(
            value: draft,
            onChanged: (next) => setState(() => _draft = next),
          ),
          if (_error.isNotEmpty) FieldError(_error),
          Button(
            label: 'Save',
            loading: _saving,
            onPressed: () => _save(draft),
          ),
          Button(
            variant: ButtonVariant.secondary,
            label: 'Reset',
            onPressed: () => setState(() => _draft = defaultFilters),
          ),
        ],
      ],
    );
  }
}
