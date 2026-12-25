import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/tiers.dart';
import '../models/panda.dart';
import '../router.dart';
import '../state/discover.dart';
import '../state/likes.dart';
import '../state/session.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_state.dart';
import '../widgets/field_error.dart';
import '../widgets/loading_state.dart';
import '../widgets/match_modal.dart';
import '../widgets/panda_row.dart';
import '../widgets/safety_error.dart';
import '../widgets/screen_header.dart';

// Pandas that liked you, for paid plans or a playing flute; liking back matches at once.
class LikesScreen extends ConsumerStatefulWidget {
  const LikesScreen({super.key});

  @override
  ConsumerState<LikesScreen> createState() => _LikesScreenState();
}

class _LikesScreenState extends ConsumerState<LikesScreen> {
  final _busy = <String>{};
  String _error = '';

  Future<void> _likeBack(Panda panda) async {
    if (!_busy.add(panda.id)) return;
    setState(() => _error = '');
    final result = await ref.read(deckProvider.notifier).likeBack(panda);
    if (!mounted) return;
    setState(() => _busy.remove(panda.id));
    if (result.perk != null) {
      context.push(Routes.paywallPage(perk: result.perk));
    } else if (result.error case final error?) {
      setState(() => _error = error);
    } else if (result.match case final match?) {
      final message = await showMatchModal(
        context,
        me: ref.read(sessionProvider).user?.profile,
        panda: panda,
        superLike: false,
      );
      if (message == true && mounted) context.push(Routes.chat(match.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final likes = ref.watch(likesProvider);
    final received = likes.received;
    final count = received?.count ?? 0;

    final List<Widget> body;
    if (received == null) {
      body = [
        likes.failed
            ? ErrorState(
                message: 'Who liked you could not be loaded.',
                onRetry: ref.read(likesProvider.notifier).refresh,
              )
            : const LoadingState(),
      ];
    } else if (received.pandas.isEmpty) {
      body = [
        EmptyState(
          emoji: 'pleading',
          title: count > 0 ? 'Upgrade to see who' : 'No new likes yet',
          message: count > 0
              ? '$count pandas liked you. Bamboo+ or a flute from the Shop shows who.'
              : 'When someone likes you, they show up here.',
          action: count > 0
              ? (
                  label: 'See plans',
                  onPressed: () =>
                      context.push(Routes.paywallPage(perk: Perk.whoLikedYou)),
                )
              : null,
        ),
      ];
    } else {
      body = [
        for (final panda in received.pandas)
          Column(
            key: ValueKey(panda.id),
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: context.ui(Spacing.s2),
            children: [
              // No photo here: the profile page has the credit.
              PandaRow(
                panda: panda,
                onTap: () => context.push(Routes.profilePage(panda.id)),
              ),
              Button(
                icon: MdiIcons.heart,
                label: 'Like ${panda.name} back',
                small: true,
                loading: _busy.contains(panda.id),
                onPressed: () => _likeBack(panda),
              ),
            ],
          ),
      ];
    }

    return ListView(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        sceneTop(context),
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom + 16,
      ),
      children: [
        const ScreenHeader(title: 'Liked you'),
        const SafetyError(),
        for (final child in body)
          Padding(
            padding: EdgeInsets.only(bottom: context.ui(Spacing.s4)),
            child: child,
          ),
        if (_error.isNotEmpty) FieldError(_error),
      ],
    );
  }
}
