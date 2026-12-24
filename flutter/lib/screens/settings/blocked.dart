import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../models/panda.dart';
import '../../state/matches.dart';
import '../../state/pandas.dart';
import '../../theme/theme.dart';
import '../../widgets/app_modal.dart';
import '../../widgets/button.dart';
import '../../widgets/card.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/photo_image.dart';
import '../../widgets/safety_error.dart';
import '../../widgets/settings_page.dart';

class BlockedScreen extends ConsumerWidget {
  const BlockedScreen({super.key});

  Future<void> _unblock(
    BuildContext context,
    WidgetRef ref,
    Panda panda,
  ) async {
    final matches = ref.read(matchesProvider.notifier);
    final confirmed = await showConfirm(
      context,
      title: 'Unblock ${panda.name}?',
      message:
          '${panda.name} can show up in Discover again. Your old match and chat stay deleted.',
      confirmLabel: 'Unblock',
    );
    if (confirmed) await matches.unblockPanda(panda.id);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final matches = ref.watch(matchesProvider);
    final known = ref.watch(pandasProvider);
    final blocked = [
      for (final id in matches.blockedIds)
        if (!matches.unblockingIds.contains(id)) ?known[id],
    ];
    return SettingsPage(
      title: 'Blocked users',
      status: switch (matches.status) {
        MatchesStatus.loading => PageStatus.loading,
        MatchesStatus.error => PageStatus.error,
        MatchesStatus.ready => PageStatus.ready,
      },
      onRetry: ref.read(matchesProvider.notifier).reload,
      children: [
        const SafetyError(),
        if (blocked.isEmpty)
          const EmptyState(
            emoji: 'happy',
            title: 'No one is blocked',
            message: 'Pandas you block show up here.',
          ),
        for (final panda in blocked)
          BambooCard(
            key: ValueKey(panda.id),
            padding: EdgeInsets.all(context.ui(Spacing.s3)),
            child: Row(
              spacing: context.ui(Spacing.s3),
              children: [
                PandaAvatar(name: panda.name, photos: panda.photos, size: 44),
                Expanded(
                  child: Text(
                    panda.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: context.metrics.button.copyWith(
                      color: context.colors.ink,
                    ),
                  ),
                ),
                Button(
                  variant: ButtonVariant.secondary,
                  label: 'Unblock',
                  semanticLabel: 'Unblock ${panda.name}',
                  compact: true,
                  small: true,
                  onPressed: () => _unblock(context, ref, panda),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
