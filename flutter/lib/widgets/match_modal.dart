import 'package:flutter/material.dart';

import '../models/panda.dart';
import '../models/user.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'app_modal.dart';
import 'photo_image.dart';

// Resolves to true when the user wants to send a message.
Future<bool?> showMatchModal(
  BuildContext context, {
  required UserProfile? me,
  required Panda panda,
  required bool superLike,
}) => showAppModal<bool>(context, (context) {
  final colors = context.colors;
  return AppModal(
    title: superLike ? 'Super match!' : "It's a match!",
    primaryAction: ModalAction(
      label: 'Send a message',
      onPressed: () => Navigator.of(context).pop(true),
    ),
    secondaryActions: [
      ModalAction(
        label: 'Keep swiping',
        onPressed: () => Navigator.of(context).pop(false),
      ),
    ],
    child: Column(
      spacing: context.ui(Spacing.s3),
      children: [
        // Shrinks as one picture where the dialog is narrow.
        FittedBox(
          fit: BoxFit.scaleDown,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            spacing: context.ui(Spacing.s4),
            children: [
              PandaAvatar(
                name: me?.name ?? '',
                photos: me?.photos ?? const [],
                size: 80,
              ),
              Icon(
                superLike ? MdiIcons.star : MdiIcons.heart,
                size: 32,
                color: superLike ? colors.accent : colors.primary,
              ),
              PandaAvatar(name: panda.name, photos: panda.photos, size: 80),
            ],
          ),
        ),
        if (panda.photos.firstOrNull case final photo?)
          PhotoCredit(photo, links: true),
        Text(
          'You and ${panda.name} like each other.',
          textAlign: TextAlign.center,
          style: context.metrics.bodyLeading.copyWith(color: colors.ink),
        ),
      ],
    ),
  );
});
