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
import 'leave.dart';
import 'profile_fields.dart';

// Edit profile: every field on one form. First-time setup uses ProfileSteps with the same fields.
class ProfileForm extends ConsumerStatefulWidget {
  const ProfileForm({
    super.key,
    required this.initial,
    required this.onSubmit,
    required this.onSaved,
  });

  final UserProfile initial;
  // Throws an error whose message is shown under the form.
  final Future<void> Function(UserProfile profile) onSubmit;
  final VoidCallback onSaved;

  @override
  ConsumerState<ProfileForm> createState() => _ProfileFormState();
}

class _ProfileFormState extends ConsumerState<ProfileForm> {
  late final _draft = ProfileDraft(ref.read(locatorProvider), widget.initial);
  // Also guards a double tap, which would upload every photo twice.
  bool _saving = false;

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving || _draft.locating || !_draft.validate(ProfileField.values)) {
      return;
    }
    setState(() => _saving = true);
    var saved = false;
    try {
      await widget.onSubmit(_draft.toProfile());
      saved = true;
    } catch (error) {
      _draft.fail(userMessage(error, 'Could not save.'));
    }
    if (!mounted) return;
    setState(() => _saving = false);
    if (!saved) return;
    afterRebuild(context, widget.onSaved);
  }

  @override
  Widget build(BuildContext context) => PopScope(
    // Holds the page while saving, so a failure is not lost with it.
    canPop: !_saving,
    child: ListenableBuilder(
      listenable: _draft,
      builder: (context, _) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s4),
        children: [
          PhotosField(_draft),
          NameAgeFields(_draft),
          BioField(_draft),
          InterestsField(_draft),
          LocationField(_draft),
          if (_draft.formError.isNotEmpty) FieldError(_draft.formError),
          Button(
            label: 'Save',
            loading: _saving,
            disabled: _draft.locating,
            onPressed: _save,
          ),
        ],
      ),
    ),
  );
}
