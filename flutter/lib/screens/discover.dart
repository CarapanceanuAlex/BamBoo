import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/deck_ads.dart';
import '../logic/filters.dart';
import '../logic/tiers.dart';
import '../models/panda.dart';
import '../models/preferences.dart';
import '../router.dart';
import '../state/discover.dart';
import '../state/preferences.dart';
import '../state/session.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/bamboo_counter.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/decor.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_state.dart';
import '../widgets/field_error.dart';
import '../widgets/filter_modal.dart';
import '../widgets/loading_state.dart';
import '../widgets/match_modal.dart';
import '../widgets/pressable.dart';
import '../widgets/safety_error.dart';
import '../widgets/swipe_burst.dart';
import '../widgets/swipe_deck.dart';
import '../widgets/text_link.dart';

class DiscoverScreen extends ConsumerStatefulWidget {
  const DiscoverScreen({super.key});

  @override
  ConsumerState<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends ConsumerState<DiscoverScreen> {
  final _deck = GlobalKey<SwipeDeckState>();
  final _bursts = GlobalKey<SwipeBurstsState>();

  DeckNotifier get _notifier => ref.read(deckProvider.notifier);

  List<DeckItem> _items() {
    final deck = ref.read(deckProvider);
    final plan = ref.read(planProvider);
    return deckWithAds(
      deck.visible(ref.read(discoveryProvider).value ?? defaultFilters),
      enabled: plan.subscription != null && !tierHasPerk(plan.tier, Perk.noAds),
      consumed: deck.consumed,
    );
  }

  // A limit hit opens the paywall on that perk; the card stays.
  void _paywall(Perk? perk) {
    if (perk != null && mounted) {
      context.push(Routes.paywallPage(perk: perk));
    }
  }

  void _shop() => context.go(Routes.shop);

  Future<void> _swiped(DeckItem item, SwipeDirection direction) async {
    switch (item) {
      // An ad never likes, uses a limit or can be undone; swiped right it opens the Shop.
      case AdItem():
        _notifier.dismissAd();
        if (direction == SwipeDirection.like) _shop();
      case PandaItem():
        _paywall(await _notifier.swipe(item.panda, direction));
    }
  }

  Future<void> _openProfile(Panda panda) async {
    final direction = await context.push<SwipeDirection>(
      Routes.profilePage(panda.id, from: ProfileSource.discover),
    );
    if (direction == null || !mounted) return;
    // Only the top card animates; another panda still in the deck is swiped in place.
    final items = _items();
    if (items.firstOrNull?.key == panda.id) {
      _deck.currentState?.swipe(direction);
    } else if (items.any((item) => item.key == panda.id)) {
      _paywall(await _notifier.swipe(panda, direction, top: false));
    }
  }

  Future<void> _showMatch(NewMatch match) async {
    final message = await showMatchModal(
      context,
      me: ref.read(sessionProvider).user?.profile,
      panda: match.panda,
      superLike: match.match.superLike,
    );
    if (!mounted) return;
    _notifier.closeMatch();
    if (message == true) context.push(Routes.chat(match.match.id));
  }

  Future<void> _filters(DiscoveryPreferences filters) async {
    final next = await showFilterModal(context, filters);
    if (next != null && mounted) await _notifier.saveFilters(next);
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(deckProvider.select((d) => d.justMatched), (_, match) {
      if (match != null) _showMatch(match);
    });
    final deck = ref.watch(deckProvider);
    final discovery = ref.watch(discoveryProvider);
    final plan = ref.watch(planProvider);
    final filters = discovery.value ?? defaultFilters;
    final active = filtersActive(filters);
    final colors = context.colors;
    final items = _items();

    final Widget body;
    if (deck.loadFailed) {
      body = _centered(
        ErrorState(
          message: 'Profiles could not be loaded.',
          onRetry: _notifier.retry,
        ),
      );
    } else if (deck.profiles == null ||
        (discovery.value == null && !discovery.failed)) {
      body = const LoadingState();
    } else if (items.isEmpty) {
      body = _centered(
        deck.available.isNotEmpty
            ? EmptyState(
                emoji: 'pleading',
                title: 'No pandas match your filters',
                message: 'Try widening your filters to see more profiles.',
                action: (
                  label: 'Clear filters',
                  onPressed: () => _notifier.saveFilters(defaultFilters),
                ),
              )
            : EmptyState(
                emoji: 'concerned_sad',
                title: 'No more pandas nearby',
                message: 'Check back later for new profiles.',
                // Liked pandas never come back, so this is only offered after a pass.
                action: deck.passedIds.isEmpty
                    ? null
                    : (label: 'Start over', onPressed: _notifier.resetPassed),
              ),
      );
    } else {
      body = SwipeDeck(
        key: _deck,
        items: items,
        // Read at swipe time: the counters reset at midnight without a rebuild.
        blockedPerk: (direction) =>
            ref.read(planProvider).blockedPerk(direction),
        onSwiped: _swiped,
        onBlocked: _paywall,
        onBurst: (direction) => _bursts.currentState?.fire(direction),
        onOpenProfile: _openProfile,
        onShop: _shop,
        onUndo: () async => _paywall(await _notifier.undo()),
        canUndo: deck.canUndo,
        superLikesLeft: plan.left(Perk.superLikes),
        undosLeft: plan.left(Perk.undos),
      );
    }

    final side = context.ui(44) < minTouchTarget
        ? minTouchTarget
        : context.ui(44);
    return Padding(
      padding: EdgeInsets.fromLTRB(
        context.ui(Spacing.s6),
        sceneTop(context),
        context.ui(Spacing.s6),
        bottomNavHeight(context) + 16,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(height: context.ui(Spacing.s3)),
          Row(
            spacing: context.ui(Spacing.s3),
            children: [
              const Expanded(
                child: Align(
                  alignment: Alignment.centerLeft,
                  child: BambooCounter(),
                ),
              ),
              Pressable(
                label: active ? 'Filters, active' : 'Filters',
                onTap: () => _filters(filters),
                borderRadius: BorderRadius.circular(Radii.pill),
                child: Container(
                  width: side,
                  height: side,
                  decoration: BoxDecoration(
                    color: colors.card,
                    shape: BoxShape.circle,
                    border: Border.all(color: colors.primary, width: 2),
                  ),
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      Icon(
                        MdiIcons.tuneVariant,
                        size: context.ui(22),
                        color: colors.primary,
                      ),
                      if (active)
                        Positioned(
                          top: 0,
                          right: 0,
                          child: Container(
                            width: 12,
                            height: 12,
                            decoration: BoxDecoration(
                              color: colors.danger,
                              shape: BoxShape.circle,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ],
          ),
          if (deck.error.isNotEmpty) _notice(FieldError(deck.error)),
          if (discovery.failed)
            _notice(
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: context.ui(Spacing.s2),
                children: [
                  const FieldError('Your saved filters could not be loaded.'),
                  TextLink(
                    text: 'Retry',
                    style: context.metrics.caption.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                    onTap: ref.read(discoveryProvider.notifier).reload,
                  ),
                ],
              ),
            ),
          const SafetyError(),
          SizedBox(height: context.ui(Spacing.s2)),
          Expanded(
            child: Stack(
              fit: StackFit.expand,
              clipBehavior: Clip.none,
              children: [
                body,
                SwipeBursts(key: _bursts),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _notice(Widget child) => Padding(
    padding: EdgeInsets.only(top: context.ui(Spacing.s2)),
    child: Center(child: child),
  );

  // Scrolls only when large text leaves too little room.
  Widget _centered(Widget child) =>
      Center(child: SingleChildScrollView(child: child));
}
