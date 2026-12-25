import 'package:flutter/material.dart';

import '../logic/interests.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'chip.dart';
import 'text_field.dart';

// Grouped, searchable interest chips. With `max`, unselected chips lock once it is reached.
class InterestPicker extends StatefulWidget {
  const InterestPicker({
    super.key,
    required this.selected,
    required this.onChanged,
    this.max,
  });

  final List<String> selected;
  final ValueChanged<List<String>> onChanged;
  final int? max;

  @override
  State<InterestPicker> createState() => _InterestPickerState();
}

class _InterestPickerState extends State<InterestPicker> {
  final _query = TextEditingController();

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  void _toggle(String id) => widget.onChanged(
    widget.selected.contains(id)
        ? [...widget.selected.where((other) => other != id)]
        : [...widget.selected, id],
  );

  @override
  Widget build(BuildContext context) {
    final metrics = context.metrics;
    final muted = context.colors.muted;
    final needle = _query.text.trim().toLowerCase();
    final found = [
      for (final interest in interests)
        if (interest.label.toLowerCase().contains(needle)) interest,
    ];
    final max = widget.max;
    final full = max != null && widget.selected.length >= max;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s3),
      children: [
        BambooTextField(
          label: 'Search interests',
          controller: _query,
          textCapitalization: TextCapitalization.none,
          onChanged: (_) => setState(() {}),
        ),
        if (max != null)
          Text(
            '${widget.selected.length}/$max picked',
            style: metrics.caption.copyWith(color: muted),
          ),
        if (found.isEmpty)
          Text(
            'No interests match "${_query.text.trim()}".',
            style: metrics.label.copyWith(color: muted),
          ),
        for (final category in interestCategories)
          if (found.any((interest) => interest.category == category))
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s2),
              children: [
                Text(category, style: metrics.label.copyWith(color: muted)),
                Wrap(
                  spacing: context.ui(Spacing.s2),
                  runSpacing: context.ui(Spacing.s2),
                  children: [
                    for (final interest in found)
                      if (interest.category == category)
                        BambooChip(
                          role: ChipRole.checkbox,
                          icon: interestIcons[interest.id],
                          label: interest.label,
                          selected: widget.selected.contains(interest.id),
                          disabled:
                              full && !widget.selected.contains(interest.id),
                          onPressed: () => _toggle(interest.id),
                        ),
                  ],
                ),
              ],
            ),
      ],
    );
  }
}
