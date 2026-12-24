import 'package:flutter/material.dart';

import '../theme/icons.dart';
import 'app_modal.dart';
import 'button.dart';

enum ChatOption { viewProfile, unmatch, report, block }

// The ⋯ menu of a chat or a profile. Unmatch and Block are confirmed before they are returned;
// null when nothing was chosen.
Future<ChatOption?> showChatOptions(
  BuildContext context, {
  required String name,
  // A chat also offers View profile and Unmatch.
  required bool chat,
}) async {
  final choice = await showAppModal<ChatOption>(context, (context) {
    ModalAction action(ChatOption option, String label, IconData icon) =>
        ModalAction(
          label: label,
          icon: icon,
          // Red, so the safety actions stand apart from the everyday ones.
          variant: option == ChatOption.report || option == ChatOption.block
              ? ButtonVariant.danger
              : null,
          onPressed: () => Navigator.of(context).pop(option),
        );
    final actions = [
      if (chat) ...[
        action(ChatOption.viewProfile, 'View profile', MdiIcons.accountOutline),
        action(ChatOption.unmatch, 'Unmatch', MdiIcons.heartBrokenOutline),
      ],
      action(ChatOption.report, 'Report', MdiIcons.flagOutline),
      action(ChatOption.block, 'Block', MdiIcons.cancel),
    ];
    return AppModal(
      title: name,
      primaryAction: actions.first,
      secondaryActions: actions.sublist(1),
    );
  });
  if (choice == null || !context.mounted) return null;
  if (choice == ChatOption.unmatch) {
    final confirmed = await showConfirm(
      context,
      title: 'Unmatch $name?',
      message: "Unmatch $name? This can't be undone.",
      confirmLabel: 'Unmatch',
    );
    return confirmed ? choice : null;
  }
  if (choice == ChatOption.block) {
    return await confirmBlock(context, name) ? choice : null;
  }
  return choice;
}

Future<bool> confirmBlock(BuildContext context, String name) => showConfirm(
  context,
  title: 'Block $name?',
  message:
      '$name will be removed from your matches and chats and you '
      "won't see each other again.",
  confirmLabel: 'Block',
);
