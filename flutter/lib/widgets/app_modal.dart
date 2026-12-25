import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'button.dart';
import 'card.dart';

class ModalAction {
  const ModalAction({
    required this.label,
    required this.onPressed,
    this.disabled = false,
    this.loading = false,
    this.variant,
    this.icon,
  });

  final String label;
  final VoidCallback onPressed;
  final bool disabled;
  final bool loading;
  // Overrides the slot's default look (primary first, secondary after).
  final ButtonVariant? variant;
  final IconData? icon;
}

// Shows an AppModal; the back button and a tap outside close it.
Future<T?> showAppModal<T>(BuildContext context, WidgetBuilder builder) {
  return showDialog<T>(
    context: context,
    barrierColor: context.colors.ink.withValues(alpha: 0.5),
    barrierLabel: 'Close',
    animationStyle: reduceMotion(context) ? AnimationStyle.noAnimation : null,
    builder: builder,
  );
}

// Resolves to true only when the user confirms.
Future<bool> showConfirm(
  BuildContext context, {
  required String title,
  required String message,
  required String confirmLabel,
}) async {
  final confirmed = await showAppModal<bool>(
    context,
    (context) => AppModal(
      title: title,
      primaryAction: ModalAction(
        label: confirmLabel,
        onPressed: () => Navigator.of(context).pop(true),
      ),
      secondaryActions: [
        ModalAction(
          label: 'Cancel',
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
      child: Text(
        message,
        style: context.metrics.body.copyWith(color: context.colors.ink),
      ),
    ),
  );
  return confirmed ?? false;
}

// Under this height, pinned actions would leave no room for the child.
const _minPinnedHeight = 400.0;

class AppModal extends StatelessWidget {
  const AppModal({
    super.key,
    required this.title,
    this.child,
    this.primaryAction,
    this.secondaryActions = const [],
    this.childMaxHeight,
  });

  final String title;
  final Widget? child;
  final ModalAction? primaryAction;
  final List<ModalAction> secondaryActions;
  // For a long child: it scrolls on its own, up to this height, and the actions stay in view.
  final double? childMaxHeight;

  @override
  Widget build(BuildContext context) {
    Widget button(ModalAction action, ButtonVariant fallback) => Button(
      label: action.label,
      onPressed: action.onPressed,
      variant: action.variant ?? fallback,
      icon: action.icon,
      disabled: action.disabled,
      loading: action.loading,
    );
    final buttons = [
      if (primaryAction != null) button(primaryAction!, ButtonVariant.primary),
      for (final action in secondaryActions)
        button(action, ButtonVariant.secondary),
    ];
    return Dialog(
      backgroundColor: Colors.transparent,
      insetPadding: const EdgeInsets.symmetric(
        horizontal: Spacing.gutter,
        vertical: Spacing.s6,
      ),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: modalMaxWidth),
        child: BambooCard(
          child: LayoutBuilder(
            builder: (context, constraints) {
              // Too low for two scroll areas: the whole dialog scrolls as one.
              final pinned =
                  childMaxHeight != null &&
                  constraints.maxHeight >= _minPinnedHeight;
              final column = Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Semantics(
                    header: true,
                    child: Text(
                      title,
                      style: context.metrics.heading.copyWith(
                        color: context.colors.primary,
                      ),
                    ),
                  ),
                  SizedBox(height: context.ui(Spacing.s3)),
                  if (pinned)
                    Flexible(
                      child: ConstrainedBox(
                        constraints: BoxConstraints(maxHeight: childMaxHeight!),
                        child: SingleChildScrollView(child: child),
                      ),
                    )
                  else
                    ?child,
                  if (buttons.isNotEmpty) ...[
                    SizedBox(height: context.ui(Spacing.s5)),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      spacing: context.ui(Spacing.s3),
                      children: buttons,
                    ),
                  ],
                ],
              );
              return pinned ? column : SingleChildScrollView(child: column);
            },
          ),
        ),
      ),
    );
  }
}
