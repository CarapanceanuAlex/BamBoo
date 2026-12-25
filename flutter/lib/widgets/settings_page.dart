import 'package:flutter/material.dart';

import '../state/saved.dart';
import '../theme/theme.dart';
import 'card.dart';
import 'decor.dart';
import 'error_state.dart';
import 'leave.dart';
import 'loading_state.dart';
import 'screen_header.dart';

enum PageStatus { loading, error, ready }

extension SavedPageStatus<T> on Saved<T> {
  PageStatus get pageStatus => failed
      ? PageStatus.error
      : value == null
      ? PageStatus.loading
      : PageStatus.ready;
}

// Shell of the pushed settings pages: back arrow and title above a scrolling body.
class SettingsPage extends StatefulWidget {
  const SettingsPage({
    super.key,
    required this.title,
    required this.children,
    this.status = PageStatus.ready,
    this.onRetry,
    this.busy = false,
    this.onClose,
    this.trailing,
  });

  final String title;
  // Shown when ready.
  final List<Widget> children;
  final PageStatus status;
  final VoidCallback? onRetry;
  // Holds the page while a save is out, so a failure is not lost with it.
  final bool busy;
  // Called once the page is gone.
  final VoidCallback? onClose;
  // On the right of the header.
  final Widget? trailing;

  @override
  State<SettingsPage> createState() => _SettingsPageState();
}

class _SettingsPageState extends State<SettingsPage> {
  @override
  void dispose() {
    // Providers cannot change while the tree is being torn down.
    if (widget.onClose case final close?) Future.microtask(close);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !widget.busy,
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        sceneTop(context),
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom +
            MediaQuery.viewInsetsOf(context).bottom +
            context.ui(Spacing.s4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s4),
        children: [
          ScreenHeader(
            title: widget.title,
            onBack: () {
              if (!widget.busy) popOrAccount(context);
            },
            trailing: widget.trailing,
          ),
          ...switch (widget.status) {
            PageStatus.loading => const [LoadingState()],
            PageStatus.error => [
              ErrorState(
                message: 'Your settings could not be loaded.',
                onRetry: widget.onRetry,
              ),
            ],
            PageStatus.ready => widget.children,
          },
        ],
      ),
    ),
  );
}

// The bordered block the settings pages group their rows in.
class SettingsCard extends StatelessWidget {
  const SettingsCard({super.key, required this.children, this.spacing});

  final List<Widget> children;
  // Before UI size.
  final double? spacing;

  @override
  Widget build(BuildContext context) => BambooCard(
    padding: EdgeInsets.all(context.ui(17)),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(spacing ?? Spacing.s3),
      children: children,
    ),
  );
}
