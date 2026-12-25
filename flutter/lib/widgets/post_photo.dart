import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/mood.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';
import 'photo_image.dart';

// A post's photo. Its link is signed for an hour, so one that fails has the feed read again, and
// says so with Try again if it still does.
class PostPhoto extends ConsumerStatefulWidget {
  const PostPhoto({super.key, required this.url, required this.label});

  final String url;
  final String label;

  @override
  ConsumerState<PostPhoto> createState() => _PostPhotoState();
}

class _PostPhotoState extends ConsumerState<PostPhoto> {
  int _attempt = 0;

  Future<void> _retry() async {
    await NetworkImage(widget.url).evict();
    if (!mounted) return;
    setState(() => _attempt++);
    await ref.read(moodProvider.notifier).retryPhoto();
  }

  @override
  Widget build(BuildContext context) => PhotoImage(
    key: ValueKey(_attempt),
    widget.url,
    label: widget.label,
    failed: _Failed(onRetry: _retry),
  );
}

class _Failed extends ConsumerStatefulWidget {
  const _Failed({required this.onRetry});

  final VoidCallback onRetry;

  @override
  ConsumerState<_Failed> createState() => _FailedState();
}

class _FailedState extends ConsumerState<_Failed> {
  @override
  void initState() {
    super.initState();
    // A store must not change while the tree is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) ref.read(moodProvider.notifier).photoFailed();
    });
  }

  @override
  Widget build(BuildContext context) => Center(
    child: Container(
      padding: EdgeInsets.all(context.ui(Spacing.s3)),
      decoration: BoxDecoration(
        color: context.colors.cardOverlay,
        borderRadius: BorderRadius.circular(Radii.card),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s2),
        children: [
          const FieldError('This photo could not be loaded.'),
          Button(label: 'Try again', small: true, onPressed: widget.onRetry),
        ],
      ),
    ),
  );
}
