import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/tiers.dart';
import '../models/panda.dart';
import '../router.dart';
import '../state/matches.dart';
import '../state/pandas.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/chat_options_modal.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/panda_card.dart';
import '../widgets/screen_header.dart';

// A panda's full profile. Opened from Discover it offers Pass, Like and Super-like, and hands the
// choice back as the page's result, so the deck moves the card.
class ProfileScreen extends ConsumerWidget {
  const ProfileScreen({super.key, required this.pandaId, this.from});

  final String pandaId;
  final ProfileSource? from;

  Future<void> _options(
    BuildContext context,
    WidgetRef ref,
    Panda panda,
  ) async {
    final choice = await showChatOptions(
      context,
      name: panda.name,
      chat: false,
    );
    if (!context.mounted || choice == null) return;
    if (choice == ChatOption.report) {
      context.push(Routes.reportPage(panda.id, profileFrom: from));
      return;
    }
    ref.read(matchesProvider.notifier).blockPanda(panda.id);
    // The chat underneath loses its match, so leave both for Matches.
    if (from == ProfileSource.chat) {
      context.go(Routes.matches);
    } else {
      goBack(context);
    }
  }

  void _choose(BuildContext context, WidgetRef ref, SwipeDirection direction) {
    // At a limit the profile stays and the paywall opens.
    final perk = ref.read(planProvider).blockedPerk(direction);
    if (perk != null) {
      context.push(Routes.paywallPage(perk: perk));
      return;
    }
    context.pop(direction);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    // A blocked panda counts as gone, even through a stale link.
    final blocked = ref.watch(
      matchesProvider.select((m) => m.blockedIds.contains(pandaId)),
    );
    final known = ref.watch(pandasProvider.select((all) => all[pandaId]));
    final panda = blocked ? null : known;
    final fromDiscover = from == ProfileSource.discover;
    final actions = [
      (SwipeDirection.pass, 'Pass', MdiIcons.close),
      (SwipeDirection.like, 'Like', MdiIcons.heart),
      (SwipeDirection.superlike, 'Super-like', MdiIcons.star),
    ];
    final bottom = MediaQuery.paddingOf(context).bottom + 16;
    return Column(
      children: [
        Expanded(
          // Header and card scroll together, up under the faded top strip.
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              Spacing.gutter,
              sceneTop(context),
              Spacing.gutter,
              panda != null && fromDiscover ? 0 : bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ScreenHeader(
                  title: panda?.name ?? 'Profile',
                  trailing: panda == null
                      ? null
                      : HeaderButton(
                          label: 'More options',
                          icon: MdiIcons.dotsHorizontal,
                          onTap: () => _options(context, ref, panda),
                        ),
                ),
                if (panda != null)
                  PandaCard(panda: panda)
                else
                  const EmptyState(
                    emoji: 'confused',
                    title: 'Profile not found',
                    message: "This panda's profile is not available.",
                  ),
              ],
            ),
          ),
        ),
        if (panda != null && fromDiscover)
          Padding(
            padding: EdgeInsets.fromLTRB(
              Spacing.gutter,
              context.ui(Spacing.s4),
              Spacing.gutter,
              bottom,
            ),
            child: Row(
              spacing: context.ui(Spacing.s3),
              children: [
                for (final (direction, label, icon) in actions)
                  Expanded(
                    child: Button(
                      label: label,
                      icon: icon,
                      compact: true,
                      variant: direction == SwipeDirection.like
                          ? ButtonVariant.primary
                          : ButtonVariant.secondary,
                      onPressed: () => _choose(context, ref, direction),
                    ),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}
