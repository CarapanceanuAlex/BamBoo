import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../logic/profile.dart';
import '../models/user.dart';
import '../state/location.dart';
import '../state/profile_draft.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';
import 'profile_fields.dart';

const _steps = [
  (title: 'Name & age', fields: [ProfileField.name, ProfileField.age]),
  (title: 'Photos', fields: [ProfileField.photos]),
  (title: 'Bio', fields: [ProfileField.bio]),
  (title: 'Interests', fields: [ProfileField.interests]),
  (title: 'Location', fields: [ProfileField.location]),
];

// First-time profile setup: one step at a time with a progress bar, validated per step.
class ProfileSteps extends ConsumerStatefulWidget {
  const ProfileSteps({super.key, required this.onSubmit});

  // Throws an error whose message is shown under the step.
  final Future<void> Function(UserProfile profile) onSubmit;

  @override
  ConsumerState<ProfileSteps> createState() => _ProfileStepsState();
}

class _ProfileStepsState extends ConsumerState<ProfileSteps> {
  late final _draft = ProfileDraft(ref.read(locatorProvider));
  int _index = 0;
  // Also guards a double tap, which would upload every photo twice.
  bool _submitting = false;

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _next() async {
    if (_submitting || !_draft.validate(_steps[_index].fields)) return;
    final last = _steps.length - 1;
    if (_index < last) {
      setState(() => _index++);
      // The device position is only asked for once the user gets to the location step.
      if (_index == last) await _draft.locate(auto: true);
      return;
    }
    if (_draft.locating) return;
    setState(() => _submitting = true);
    try {
      await widget.onSubmit(_draft.toProfile());
    } catch (error) {
      _draft.fail(userMessage(error, 'Could not save.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final step = _steps[_index];
    final last = _index == _steps.length - 1;
    final label = 'Step ${_index + 1} of ${_steps.length}: ${step.title}';
    return ListenableBuilder(
      listenable: _draft,
      builder: (context, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s4),
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: context.ui(Spacing.s2),
            children: [
              Text(
                label,
                style: context.metrics.label.copyWith(color: colors.muted),
              ),
              Semantics(
                label: 'Progress',
                value: '${_index + 1} of ${_steps.length}',
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(Radii.pill),
                  child: LinearProgressIndicator(
                    value: (_index + 1) / _steps.length,
                    minHeight: context.ui(8),
                    color: colors.primary,
                    backgroundColor: colors.border,
                    // The bar is described above.
                    semanticsLabel: '',
                  ),
                ),
              ),
            ],
          ),
          KeyedSubtree(
            key: ValueKey(_index),
            child: switch (_index) {
              0 => NameAgeFields(_draft),
              1 => PhotosField(_draft),
              2 => BioField(_draft),
              3 => InterestsField(_draft),
              _ => LocationField(_draft),
            },
          ),
          if (_draft.formError.isNotEmpty) FieldError(_draft.formError),
          Row(
            spacing: context.ui(Spacing.s3),
            children: [
              if (_index > 0)
                Expanded(
                  child: Button(
                    variant: ButtonVariant.secondary,
                    label: 'Back',
                    compact: true,
                    disabled: _submitting,
                    onPressed: () => setState(() => _index--),
                  ),
                ),
              Expanded(
                child: Button(
                  label: last ? 'Start swiping' : 'Next',
                  compact: true,
                  loading: _submitting,
                  disabled: last && _draft.locating,
                  onPressed: _next,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
