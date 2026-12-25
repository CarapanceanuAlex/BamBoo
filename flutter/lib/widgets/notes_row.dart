import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/emojis.dart';
import '../models/panda.dart';
import '../router.dart';
import '../state/matches.dart';
import '../state/pandas.dart';
import '../state/session.dart';
import '../state/status.dart';
import '../theme/theme.dart';
import 'decor.dart';
import 'emoji_text.dart';
import 'photo_image.dart';
import 'pressable.dart';
import 'tab_swipe.dart';

const _avatar = 64.0;
// The bubble sits on the avatar's top edge and reaches this far down it.
const _overlap = 14.0;

// Your note first, then matches that have one.
class NotesRow extends ConsumerWidget {
  const NotesRow({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final me = ref.watch(sessionProvider.select((s) => s.user?.profile));
    final matches = ref.watch(matchesProvider.select((m) => m.matches));
    final pandas = ref.watch(pandasProvider);
    final mine = ref.watch(myStatusProvider.select((s) => s?.text));
    // Also when the notes are too few to scroll.
    return NoTabSwipe(
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: context.ui(Spacing.s3),
          children: [
            _Note(
              label: mine == null
                  ? 'Add your note'
                  : 'Your note: ${spokenText(mine)}. Edit',
              note: mine ?? '+ Your note',
              muted: mine == null,
              name: 'You',
              photoName: me?.name ?? 'You',
              photos: me?.photos ?? const [],
              onTap: () => context.go(Routes.account),
            ),
            for (final match in matches)
              if (pandas[match.pandaId] case final Panda panda
                  when panda.status != null)
                _Note(
                  key: ValueKey(match.id),
                  label:
                      "${panda.name}'s note: ${spokenText(panda.status!.text)}. Open chat",
                  note: panda.status!.text,
                  name: panda.name,
                  photoName: panda.name,
                  photos: panda.photos,
                  badge: TierBadge(tier: panda.tier, small: true),
                  onTap: () => context.push(Routes.chat(match.id)),
                ),
          ],
        ),
      ),
    );
  }
}

class _Note extends StatelessWidget {
  const _Note({
    super.key,
    required this.label,
    required this.note,
    required this.name,
    required this.photoName,
    required this.photos,
    required this.onTap,
    this.muted = false,
    this.badge,
  });

  final String label;
  final String note;
  final String name;
  final String photoName;
  final List<Photo> photos;
  final VoidCallback onTap;
  final bool muted;
  final Widget? badge;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final style = context.metrics.meta.copyWith(height: 1.25);
    final avatar = context.ui(_avatar);
    // Room for a two-line bubble above the avatar, at any text size.
    final above = (style.fontSize! * 2.5 + 10 - _overlap).ceilToDouble();
    return Pressable(
      label: label,
      onTap: onTap,
      child: SizedBox(
        width: 104,
        child: Column(
          spacing: context.ui(Spacing.s1),
          children: [
            SizedBox(
              height: above + avatar,
              child: Stack(
                alignment: Alignment.bottomCenter,
                children: [
                  PandaAvatar(name: photoName, photos: photos, size: _avatar),
                  Positioned(
                    bottom: avatar - _overlap,
                    child: Container(
                      constraints: const BoxConstraints(maxWidth: 100),
                      padding: EdgeInsets.symmetric(
                        horizontal: context.ui(Spacing.s2),
                        vertical: 4,
                      ),
                      decoration: BoxDecoration(
                        color: colors.card,
                        border: Border.all(color: colors.border),
                        borderRadius: BorderRadius.circular(Radii.bubble),
                      ),
                      child: EmojiText(
                        note,
                        maxLines: 2,
                        textAlign: TextAlign.center,
                        style: style.copyWith(
                          color: muted ? colors.muted : colors.ink,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              spacing: context.ui(Spacing.s1),
              children: [
                Flexible(
                  child: Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.metrics.meta.copyWith(color: colors.muted),
                  ),
                ),
                ?badge,
              ],
            ),
          ],
        ),
      ),
    );
  }
}
