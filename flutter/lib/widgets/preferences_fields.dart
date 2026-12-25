import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/filters.dart';
import '../logic/interests.dart';
import '../models/preferences.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'interest_picker.dart';
import 'pressable.dart';

// Age, distance and interests; shared by Discover's filter sheet and the preferences page.
class PreferencesFields extends StatelessWidget {
  const PreferencesFields({
    super.key,
    required this.value,
    required this.onChanged,
  });

  final DiscoveryPreferences value;
  final ValueChanged<DiscoveryPreferences> onChanged;

  @override
  Widget build(BuildContext context) {
    final distance = value.maxDistanceKm;
    Widget section(String title, List<Widget> children) => Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s2),
      children: [
        Text(
          title,
          style: context.metrics.label.copyWith(color: context.colors.muted),
        ),
        ...children,
      ],
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s5),
      children: [
        section('Age', [
          _Stepper(
            label: 'Min age',
            value: '${value.minAge}',
            onDecrease: () => onChanged(stepMinAge(value, -1)),
            onIncrease: () => onChanged(stepMinAge(value, 1)),
          ),
          _Stepper(
            label: 'Max age',
            value: '${value.maxAge}',
            onDecrease: () => onChanged(stepMaxAge(value, -1)),
            onIncrease: () => onChanged(stepMaxAge(value, 1)),
          ),
        ]),
        section('Distance', [
          _Stepper(
            label: 'Max distance',
            value: distance == null ? 'Any' : '$distance km',
            onDecrease: () => onChanged(stepDistance(value, up: false)),
            onIncrease: () => onChanged(stepDistance(value, up: true)),
          ),
        ]),
        section('Interests', [
          InterestPicker(
            selected: value.interests,
            max: maxInterests,
            onChanged: (next) => onChanged(value.copyWith(interests: next)),
          ),
        ]),
      ],
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({
    required this.label,
    required this.value,
    required this.onDecrease,
    required this.onIncrease,
  });

  final String label;
  final String value;
  final VoidCallback onDecrease;
  final VoidCallback onIncrease;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final side = max(context.ui(44), minTouchTarget);
    Widget button(String name, IconData icon, VoidCallback onTap) => Pressable(
      label: '$name $label',
      onTap: onTap,
      borderRadius: BorderRadius.circular(Radii.pill),
      child: Container(
        width: side,
        height: side,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: colors.primary, width: 2),
        ),
        child: Icon(icon, size: context.ui(20), color: colors.primary),
      ),
    );
    // The buttons drop under the label when both do not fit on one line.
    return SizedBox(
      width: double.infinity,
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          Text(label, style: context.metrics.body.copyWith(color: colors.ink)),
          Row(
            mainAxisSize: MainAxisSize.min,
            spacing: context.ui(Spacing.s3),
            children: [
              button('Decrease', MdiIcons.minus, onDecrease),
              ConstrainedBox(
                constraints: BoxConstraints(minWidth: context.ui(56)),
                child: Text(
                  value,
                  textAlign: TextAlign.center,
                  style: context.metrics.button.copyWith(color: colors.ink),
                ),
              ),
              button('Increase', MdiIcons.plus, onIncrease),
            ],
          ),
        ],
      ),
    );
  }
}
