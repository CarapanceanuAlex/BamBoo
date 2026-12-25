import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../api/api_error.dart';
import '../../logic/account.dart';
import '../../logic/profile.dart';
import '../../models/user.dart';
import '../../state/session.dart';
import '../../theme/icons.dart';
import '../../theme/theme.dart';
import '../../widgets/button.dart';
import '../../widgets/field_error.dart';
import '../../widgets/settings_page.dart';
import '../../widgets/text_field.dart';

enum _Part { email, name, bio, form }

class AccountDetailsScreen extends ConsumerStatefulWidget {
  const AccountDetailsScreen({super.key});

  @override
  ConsumerState<AccountDetailsScreen> createState() =>
      _AccountDetailsScreenState();
}

class _AccountDetailsScreenState extends ConsumerState<AccountDetailsScreen> {
  late final User? _initial = ref.read(sessionProvider).user;
  late final _email = TextEditingController(text: _initial?.email);
  late final _name = TextEditingController(text: _initial?.profile?.name);
  late final _bio = TextEditingController(text: _initial?.profile?.bio);
  Map<_Part, String> _errors = {};
  bool _saving = false;
  bool _saved = false;
  bool _sending = false;
  bool _sent = false;
  String _passwordError = '';

  @override
  void dispose() {
    for (final controller in [_email, _name, _bio]) {
      controller.dispose();
    }
    super.dispose();
  }

  // A social login's email belongs to its provider.
  ({bool email, bool profile}) _changes(User? user) => (
    email:
        socialProvider(user?.id ?? '') == null &&
        _email.text.trim() != (user?.email ?? ''),
    profile:
        _name.text.trim() != (user?.profile?.name ?? '') ||
        _bio.text.trim() != (user?.profile?.bio ?? ''),
  );

  void _edited(String _) => setState(() => _saved = false);

  Future<void> _save() async {
    if (_saving) return;
    final session = ref.read(sessionProvider.notifier);
    final user = ref.read(sessionProvider).user;
    final changed = _changes(user);
    final email = _email.text.trim();
    final name = _name.text.trim();
    final bio = _bio.text.trim();
    final invalid = <_Part, String>{
      if (changed.email && !isValidEmail(email))
        _Part.email: 'Enter a valid email.',
      if (changed.profile) ...{
        _Part.name: ?nameProblem(name),
        _Part.bio: ?bioProblem(bio),
      },
    };
    setState(() {
      _errors = invalid;
      _saved = false;
      _saving = invalid.isEmpty;
    });
    if (invalid.isNotEmpty) return;

    final failed = <_Part, String>{};
    // Each part saves on its own, so one failing does not lose the other.
    if (changed.email) {
      try {
        await session.updateEmail(email);
        // Auth0 may store it written differently.
        if (mounted) {
          _email.text = ref.read(sessionProvider).user?.email ?? email;
        }
      } catch (error) {
        failed[_Part.email] = userMessage(
          error,
          'Could not change your email.',
        );
      }
    }
    final profile = user?.profile;
    if (changed.profile && profile != null) {
      try {
        await session.saveProfile(profile.copyWith(name: name, bio: bio));
      } catch (error) {
        failed[_Part.form] = userMessage(error, 'Could not save your details.');
      }
    }
    if (!mounted) return;
    setState(() {
      _errors = failed;
      _saved = failed.isEmpty;
      _saving = false;
    });
  }

  Future<void> _resetPassword() async {
    if (_sending) return;
    setState(() {
      _sending = true;
      _sent = false;
      _passwordError = '';
    });
    try {
      await ref.read(sessionProvider.notifier).requestPasswordReset();
      _sent = true;
    } catch (error) {
      _passwordError = userMessage(error, 'Could not send the email.');
    }
    if (mounted) setState(() => _sending = false);
  }

  // Announced when it appears.
  Widget _notice(String text) => Semantics(
    liveRegion: true,
    child: Text(
      text,
      style: context.metrics.caption.copyWith(
        color: context.colors.ink,
        fontWeight: FontWeight.w700,
      ),
    ),
  );

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(sessionProvider.select((s) => s.user));
    final changed = _changes(user);
    final provider = socialProvider(user?.id ?? '');
    final colors = context.colors;
    final metrics = context.metrics;
    return SettingsPage(
      title: 'Account details',
      busy: _saving || _sending,
      children: [
        SettingsCard(
          spacing: Spacing.s4,
          children: [
            BambooTextField(
              label: 'Email',
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              textCapitalization: TextCapitalization.none,
              autofillHints: const [AutofillHints.email],
              readOnly: provider != null,
              onChanged: _edited,
              error: _errors[_Part.email],
            ),
            if (provider != null)
              Text(
                'Your email is managed by $provider; change it there.',
                style: metrics.caption.copyWith(color: colors.muted),
              ),
            BambooTextField(
              label: 'Name',
              controller: _name,
              maxLength: nameMaxLength,
              textCapitalization: TextCapitalization.words,
              onChanged: _edited,
              error: _errors[_Part.name],
            ),
            BambooTextField(
              label: 'About me',
              controller: _bio,
              maxLength: bioMaxLength,
              multiline: true,
              onChanged: _edited,
              error: _errors[_Part.bio],
            ),
            if (_errors[_Part.form] case final error?) FieldError(error),
            if (_saved) _notice('Saved.'),
            Button(
              label: 'Save',
              disabled: !changed.email && !changed.profile,
              loading: _saving,
              onPressed: _save,
            ),
          ],
        ),
        SettingsCard(
          children: [
            Text('Password', style: metrics.label.copyWith(color: colors.ink)),
            Text(
              provider == null
                  ? 'We email you a link to choose a new password.'
                  : 'You sign in with $provider; change your password there.',
              style: metrics.caption.copyWith(color: colors.muted),
            ),
            if (provider == null) ...[
              Button(
                variant: ButtonVariant.secondary,
                icon: MdiIcons.lockReset,
                label: 'Change password',
                small: true,
                loading: _sending,
                onPressed: _resetPassword,
              ),
              if (_sent)
                _notice('Check your email for a link to set a new password.'),
              if (_passwordError.isNotEmpty) FieldError(_passwordError),
            ],
          ],
        ),
      ],
    );
  }
}
