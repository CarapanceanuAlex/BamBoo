import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../state/session.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';

class LogOutButton extends ConsumerStatefulWidget {
  const LogOutButton({super.key, this.small = false});

  final bool small;

  @override
  ConsumerState<LogOutButton> createState() => _LogOutButtonState();
}

class _LogOutButtonState extends ConsumerState<LogOutButton> {
  String _error = '';

  Future<void> _logOut() async {
    setState(() => _error = '');
    try {
      await ref.read(sessionProvider.notifier).logOut();
    } catch (error) {
      if (mounted) setState(() => _error = userMessage(error));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s3),
      children: [
        Button(
          variant: ButtonVariant.secondary,
          icon: MdiIcons.logout,
          label: 'Log out',
          small: widget.small,
          onPressed: _logOut,
        ),
        if (_error.isNotEmpty) Center(child: FieldError(_error)),
      ],
    );
  }
}
