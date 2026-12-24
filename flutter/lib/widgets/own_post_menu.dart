import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_error.dart';
import '../router.dart';
import '../state/mood.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'app_modal.dart';
import 'button.dart';
import 'field_error.dart';

// The menu of one of my posts: Earnings, and Delete post with a confirm step.
Future<void> showOwnPostMenu(BuildContext context, String postId) =>
    showAppModal<void>(context, (_) => _OwnPostMenu(postId: postId));

class _OwnPostMenu extends ConsumerStatefulWidget {
  const _OwnPostMenu({required this.postId});

  final String postId;

  @override
  ConsumerState<_OwnPostMenu> createState() => _OwnPostMenuState();
}

class _OwnPostMenuState extends ConsumerState<_OwnPostMenu> {
  // Only coin unlocks earn. Read once: the post leaves the list while it is deleted.
  late final _earns =
      ref
          .read(moodPostsProvider)
          .where((p) => p.id == widget.postId)
          .firstOrNull
          ?.coinPrice !=
      null;
  bool _confirming = false;
  bool _busy = false;
  String _error = '';

  void _close() => Navigator.of(context).pop();

  Future<void> _delete() async {
    setState(() {
      _busy = true;
      _error = '';
    });
    try {
      await ref.read(moodProvider.notifier).deletePost(widget.postId);
      if (mounted) _close();
    } catch (error) {
      if (mounted) {
        setState(() {
          _busy = false;
          _error = userMessage(error, 'Could not delete the post. Try again.');
        });
      }
    }
  }

  void _earnings() {
    final router = GoRouter.of(context);
    _close();
    router.push(Routes.earningsPage(widget.postId));
  }

  @override
  Widget build(BuildContext context) {
    // Held while deleting, so a failure is not lost with the menu.
    return PopScope(
      canPop: !_busy,
      child: _confirming
          ? AppModal(
              title: 'Delete this post?',
              primaryAction: ModalAction(
                label: 'Delete',
                variant: ButtonVariant.danger,
                loading: _busy,
                onPressed: _delete,
              ),
              secondaryActions: [
                ModalAction(
                  label: 'Cancel',
                  disabled: _busy,
                  onPressed: _close,
                ),
              ],
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: context.ui(Spacing.s3),
                children: [
                  Text(
                    'The photo and its comments are gone for good.',
                    style: context.metrics.body.copyWith(
                      color: context.colors.ink,
                    ),
                  ),
                  if (_error.isNotEmpty) FieldError(_error),
                ],
              ),
            )
          : AppModal(
              title: 'Your post',
              secondaryActions: [
                ModalAction(label: 'Cancel', onPressed: _close),
              ],
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: context.ui(Spacing.s3),
                children: [
                  if (_earns)
                    Button(
                      variant: ButtonVariant.secondary,
                      icon: MdiIcons.cashMultiple,
                      label: 'Earnings',
                      onPressed: _earnings,
                    ),
                  Button(
                    variant: ButtonVariant.danger,
                    icon: MdiIcons.deleteOutline,
                    label: 'Delete post',
                    onPressed: () => setState(() => _confirming = true),
                  ),
                ],
              ),
            ),
    );
  }
}
