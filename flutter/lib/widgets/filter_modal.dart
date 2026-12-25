import 'package:flutter/material.dart';

import '../logic/filters.dart';
import '../models/preferences.dart';
import 'app_modal.dart';
import 'preferences_fields.dart';

// Resolves to the applied filters, or null when closed.
Future<DiscoveryPreferences?> showFilterModal(
  BuildContext context,
  DiscoveryPreferences filters,
) => showAppModal<DiscoveryPreferences>(context, (_) => _FilterModal(filters));

class _FilterModal extends StatefulWidget {
  const _FilterModal(this.filters);

  final DiscoveryPreferences filters;

  @override
  State<_FilterModal> createState() => _FilterModalState();
}

class _FilterModalState extends State<_FilterModal> {
  // Edits stay in a draft until Apply, so closing the sheet discards them.
  late DiscoveryPreferences _draft = widget.filters;

  @override
  Widget build(BuildContext context) {
    return AppModal(
      title: 'Filters',
      primaryAction: ModalAction(
        label: 'Apply',
        onPressed: () => Navigator.of(context).pop(_draft),
      ),
      secondaryActions: [
        ModalAction(
          label: 'Reset',
          onPressed: () => setState(() => _draft = defaultFilters),
        ),
      ],
      childMaxHeight: 380,
      child: PreferencesFields(
        value: _draft,
        onChanged: (next) => setState(() => _draft = next),
      ),
    );
  }
}
