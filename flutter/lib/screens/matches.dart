import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../state/matches.dart';
import '../state/pandas.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/bamboo_counter.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_state.dart';
import '../widgets/liked_you_row.dart';
import '../widgets/loading_state.dart';
import '../widgets/match_row.dart';
import '../widgets/notes_row.dart';
import '../widgets/poller.dart';
import '../widgets/pressable.dart';
import '../widgets/safety_error.dart';
import '../widgets/search_pill.dart';

const matchesPollInterval = Duration(seconds: 15);

class MatchesScreen extends ConsumerStatefulWidget {
  const MatchesScreen({super.key});

  @override
  ConsumerState<MatchesScreen> createState() => _MatchesScreenState();
}

class _MatchesScreenState extends ConsumerState<MatchesScreen> {
  final _search = TextEditingController();

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _sync() => ref.read(matchesProvider.notifier).sync();

  Widget _searchBar(BuildContext context) {
    final colors = context.colors;
    return Row(
      spacing: context.ui(Spacing.s3),
      children: [
        const BambooCounter(),
        Expanded(
          child: SearchPill(
            label: 'Search matches',
            hint: 'Search',
            controller: _search,
            onChanged: (_) => setState(() {}),
            color: colors.card,
            trailing: _search.text.isEmpty
                ? null
                : Pressable(
                    label: 'Clear search',
                    onTap: () => setState(_search.clear),
                    borderRadius: BorderRadius.circular(Radii.pill),
                    child: SizedBox.square(
                      dimension: minTouchTarget,
                      child: Icon(
                        MdiIcons.closeCircle,
                        size: 18,
                        color: colors.muted,
                      ),
                    ),
                  ),
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(matchesProvider);
    final pandas = ref.watch(pandasProvider);
    final query = _search.text.trim();
    final searching = query.isNotEmpty;
    final shown = searching
        ? state.matches
              .where(
                (m) =>
                    pandas[m.pandaId]?.name.toLowerCase().contains(
                      query.toLowerCase(),
                    ) ??
                    false,
              )
              .toList()
        : state.matches;

    final Widget? empty = switch (state.status) {
      MatchesStatus.loading => const LoadingState(),
      MatchesStatus.error => ErrorState(
        message: 'Matches could not be loaded.',
        onRetry: ref.read(matchesProvider.notifier).reload,
      ),
      _ when state.matches.isEmpty => const EmptyState(
        emoji: 'pleading',
        title: 'No matches yet',
        message: 'Matches will appear here once profiles are available.',
      ),
      _ when shown.isEmpty => Padding(
        padding: EdgeInsets.symmetric(vertical: context.ui(Spacing.s6)),
        child: Text(
          'No matches named “$query”',
          textAlign: TextAlign.center,
          style: context.metrics.body.copyWith(color: context.colors.muted),
        ),
      ),
      _ => null,
    };

    final header = [
      SizedBox(height: context.ui(Spacing.s3)),
      _searchBar(context),
      const SafetyError(),
      if (searching)
        SizedBox(height: context.ui(Spacing.s4))
      else ...[
        SizedBox(height: context.ui(Spacing.s2)),
        const NotesRow(),
        SizedBox(height: context.ui(Spacing.s4)),
        const LikedYouRow(),
      ],
    ];

    return Poller(
      interval: matchesPollInterval,
      onPoll: _sync,
      onShow: _sync,
      child: CustomScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        slivers: [
          SliverPadding(
            padding: EdgeInsets.fromLTRB(
              Spacing.gutter,
              sceneTop(context),
              Spacing.gutter,
              bottomNavHeight(context) + 24,
            ),
            sliver: SliverMainAxisGroup(
              slivers: [
                SliverList.list(children: header),
                if (empty != null)
                  SliverToBoxAdapter(child: empty)
                else
                  SliverList.separated(
                    itemCount: shown.length,
                    separatorBuilder: (_, _) =>
                        SizedBox(height: context.ui(Spacing.s3)),
                    itemBuilder: (_, i) =>
                        MatchRow(key: ValueKey(shown[i].id), match: shown[i]),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
