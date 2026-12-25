import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/distance.dart';
import '../logic/interests.dart';
import '../logic/text.dart';
import '../logic/tiers.dart';
import '../logic/time.dart';
import '../models/panda.dart';
import '../state/session.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'ai_tag.dart';
import 'card.dart';
import 'card_fill.dart';
import 'decor.dart';
import 'emoji_text.dart';
import 'photo_image.dart';

// The profile page pages through every photo; swipe cards show the first and a shortened bio.
class PandaCard extends ConsumerWidget {
  const PandaCard({
    super.key,
    required this.panda,
    this.compact = false,
    this.bioLines = 3,
  });

  final Panda panda;
  final bool compact;
  // Where the bio is cut when compact.
  final int bioLines;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mine = ref.watch(
      sessionProvider.select((s) => s.user?.profile?.interests ?? const []),
    );
    final tier = ref.watch(planProvider.select((plan) => plan.tier));
    // Premium radar: a hint only; reporting stays manual.
    final suspicious = tierHasPerk(tier, Perk.impostorRadar) && panda.impostor;
    final colors = context.colors;
    final metrics = context.metrics;
    final gap = context.ui(Spacing.s3);
    final status = compact ? null : panda.status;
    final distance = panda.distanceKm;

    final details = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s1),
      children: [
        Row(
          spacing: context.ui(Spacing.s2),
          children: [
            Flexible(
              child: Text(
                '${panda.name}, ${panda.age}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: metrics.cardName.copyWith(color: colors.ink),
              ),
            ),
            TierBadge(tier: panda.tier),
          ],
        ),
        Text(
          distance == null
              ? panda.location
              : '${distanceAway(distance)} · ${panda.location}',
          style: metrics.label.copyWith(
            color: colors.muted,
            fontWeight: FontWeight.w400,
          ),
        ),
        if (status != null)
          Align(
            alignment: Alignment.centerLeft,
            child: Container(
              padding: EdgeInsets.symmetric(
                horizontal: context.ui(Spacing.s3),
                vertical: context.ui(Spacing.s1),
              ),
              decoration: BoxDecoration(
                color: colors.background,
                border: Border.all(color: colors.border),
                borderRadius: BorderRadius.circular(Radii.bubble),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                spacing: context.ui(Spacing.s2),
                children: [
                  Flexible(
                    child: EmojiText(
                      status.text,
                      style: metrics.label.copyWith(
                        color: colors.ink,
                        fontWeight: FontWeight.w400,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ),
                  Text(
                    '· ${timeAgo(status.updatedAt, DateTime.now())}',
                    style: metrics.meta.copyWith(color: colors.muted),
                  ),
                ],
              ),
            ),
          ),
        if (panda.trait case final trait?)
          Text(
            trait,
            style: metrics.body.copyWith(
              color: colors.primary,
              fontWeight: FontWeight.w700,
            ),
          ),
        if (panda.kind == PandaKind.ai || suspicious || panda.boosted)
          Wrap(
            spacing: context.ui(Spacing.s2),
            runSpacing: context.ui(Spacing.s1),
            children: [
              if (panda.kind == PandaKind.ai) const AiTag(),
              if (panda.boosted)
                _Tag(
                  label: 'Boosted',
                  icon: MdiIcons.fire,
                  color: colors.lucky,
                ),
              if (suspicious)
                _Tag(
                  label: 'Something seems off…',
                  icon: MdiIcons.incognito,
                  color: colors.gold,
                ),
            ],
          ),
        Text(
          panda.bio,
          maxLines: compact ? bioLines : null,
          overflow: compact ? TextOverflow.ellipsis : null,
          style: metrics.bodyLeading.copyWith(color: colors.ink),
        ),
      ],
    );

    final chips = Wrap(
      spacing: context.ui(Spacing.s2),
      runSpacing: context.ui(Spacing.s2),
      children: [
        for (final interest in getInterests(sharedFirst(panda.interests, mine)))
          _InterestTag(interest, shared: mine.contains(interest.id)),
      ],
    );

    return BambooCard(
      padding: EdgeInsets.all(context.ui(Spacing.s4)),
      child: compact
          ? CardFill(
              spacing: gap,
              children: [
                Expanded(child: SizedBox(height: 100, child: _Photo(panda))),
                if (panda.photos.firstOrNull case final photo?
                    when !photo.uploaded)
                  PhotoCredit(photo),
                details,
                chips,
              ],
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: gap,
              children: [_Gallery(panda), details, chips],
            ),
    );
  }
}

// The first photo, or the big ink initial when there is none.
class _Photo extends StatelessWidget {
  const _Photo(this.panda, {this.photo});

  final Panda panda;
  final Photo? photo;

  @override
  Widget build(BuildContext context) {
    final shown = photo ?? panda.photos.firstOrNull;
    return Container(
      alignment: Alignment.center,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: context.colors.ink,
        borderRadius: BorderRadius.circular(Radii.md),
      ),
      child: shown == null
          ? ExcludeSemantics(
              child: FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  initial(panda.name),
                  style: context.metrics.heroGlyph.copyWith(
                    color: context.colors.card,
                  ),
                ),
              ),
            )
          : PhotoImage(shown.url, label: 'Photo of ${panda.name}'),
    );
  }
}

class _Gallery extends StatefulWidget {
  const _Gallery(this.panda);

  final Panda panda;

  @override
  State<_Gallery> createState() => _GalleryState();
}

class _GalleryState extends State<_Gallery> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final photos = widget.panda.photos;
    final index = _index < photos.length ? _index : 0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s1),
      children: [
        AspectRatio(
          aspectRatio: 3 / 4,
          child: photos.length < 2
              ? _Photo(widget.panda)
              : Stack(
                  fit: StackFit.expand,
                  children: [
                    PageView(
                      onPageChanged: (page) => setState(() => _index = page),
                      children: [
                        for (final photo in photos)
                          _Photo(widget.panda, photo: photo),
                      ],
                    ),
                    Positioned(
                      top: 8,
                      right: 8,
                      child: ExcludeSemantics(
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 2,
                          ),
                          decoration: BoxDecoration(
                            color: context.colors.ink,
                            borderRadius: BorderRadius.circular(Radii.pill),
                          ),
                          child: Text(
                            '${index + 1}/${photos.length}',
                            style: context.metrics.meta.copyWith(
                              color: context.colors.card,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
        ),
        if (photos.isNotEmpty)
          PhotoCredit(
            photos[index],
            // Its own state, so one photo's failed link is not shown under the next.
            key: ValueKey(photos[index].id),
            links: true,
          ),
      ],
    );
  }
}

// An outlined pill: the AI marker, a running boost or the impostor hint.
class _Tag extends StatelessWidget {
  const _Tag({required this.label, this.icon, this.color});

  final String label;
  final IconData? icon;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s2),
        vertical: 1,
      ),
      decoration: BoxDecoration(
        border: Border.all(color: color ?? colors.primary),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s1),
        children: [
          if (icon != null) Icon(icon, size: 14, color: color),
          Flexible(
            child: Text(
              label,
              style: context.metrics.meta.copyWith(color: colors.ink),
            ),
          ),
        ],
      ),
    );
  }
}

// Shared interests are filled, the rest outlined.
class _InterestTag extends StatelessWidget {
  const _InterestTag(this.interest, {required this.shared});

  final Interest interest;
  final bool shared;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final foreground = shared ? colors.onPrimary : colors.primary;
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s3),
        vertical: context.ui(Spacing.s1),
      ),
      decoration: BoxDecoration(
        color: shared ? colors.primary : null,
        border: Border.all(color: colors.primary),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s1),
        children: [
          Icon(interestIcons[interest.id], size: 14, color: foreground),
          Flexible(
            child: Text(
              interest.label,
              style: context.metrics.caption.copyWith(
                color: foreground,
                fontWeight: shared ? FontWeight.w700 : null,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
