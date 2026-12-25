import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../state/session.dart';
import '../theme/theme.dart';
import 'app_modal.dart';
import 'field_error.dart';
import 'text_field.dart';

// Typed to enable the delete button.
const _word = 'DELETE';

Future<void> showDeleteAccount(BuildContext context) =>
    showAppModal<void>(context, (_) => const _DeleteAccountModal());

class _DeleteAccountModal extends ConsumerStatefulWidget {
  const _DeleteAccountModal();

  @override
  ConsumerState<_DeleteAccountModal> createState() =>
      _DeleteAccountModalState();
}

class _DeleteAccountModalState extends ConsumerState<_DeleteAccountModal> {
  String _typed = '';
  bool _busy = false;
  String _error = '';

  Future<void> _delete() async {
    if (_busy || _typed != _word) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      // The route guards then leave for the welcome screen.
      await ref.read(sessionProvider.notifier).deleteAccount();
      if (mounted && (ModalRoute.of(context)?.isCurrent ?? false)) {
        Navigator.of(context).pop();
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = userMessage(error, 'Could not delete your account.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    // Stays open while deleting, so a failure is always seen.
    canPop: !_busy,
    child: AppModal(
      title: 'Delete your account?',
      primaryAction: ModalAction(
        label: 'Delete my account',
        onPressed: _delete,
        disabled: _typed != _word,
        loading: _busy,
      ),
      secondaryActions: [
        ModalAction(
          label: 'Cancel',
          disabled: _busy,
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s3),
        children: [
          Text(
            'This is permanent. Your profile, photos, matches and chats are '
            'deleted and cannot be restored.',
            style: context.metrics.body.copyWith(color: context.colors.ink),
          ),
          BambooTextField(
            label: 'Type $_word to confirm',
            textCapitalization: TextCapitalization.characters,
            onChanged: (value) => setState(() => _typed = value),
          ),
          if (_error.isNotEmpty) FieldError(_error),
        ],
      ),
    ),
  );
}
