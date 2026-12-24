import 'package:flutter/material.dart';

import '../logic/distance.dart';
import '../models/panda.dart';
import '../theme/theme.dart';
import 'card.dart';
import 'photo_image.dart';
import 'pressable.dart';

class PandaRow extends StatelessWidget {
  const PandaRow({
    super.key,
    required this.panda,
    required this.onTap,
    this.photos = const [],
  });

  final Panda panda;
  final VoidCallback onTap;
  // Passed in: Unsplash photos only show with their credit.
  final List<Photo> photos;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    final distance = panda.distanceKm;
    return Pressable(
      label:
          '${panda.name}, ${panda.age}'
          '${distance == null ? '' : ', ${distanceAway(distance)}'}. Open profile',
      borderRadius: BorderRadius.circular(Radii.card),
      onTap: onTap,
      child: BambooCard(
        padding: EdgeInsets.all(context.ui(Spacing.s3)),
        child: Row(
          spacing: context.ui(Spacing.s3),
          children: [
            PandaAvatar(name: panda.name, photos: photos),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${panda.name}, ${panda.age}',
                    style: metrics.button.copyWith(
                      color: colors.ink,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  Text(
                    panda.trait ?? panda.bio,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: metrics.caption.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
            if (distance != null)
              Text(
                '$distance km',
                style: metrics.meta.copyWith(color: colors.muted),
              ),
          ],
        ),
      ),
    );
  }
}
