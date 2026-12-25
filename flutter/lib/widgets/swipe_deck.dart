import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../logic/deck_ads.dart';
import '../logic/swipe.dart';
import '../logic/tiers.dart';
import '../models/panda.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';
import 'swipe_card.dart';
import 'tab_swipe.dart';

// Null is a refused swipe.
void _haptic(SwipeDirection? direction) {
  final feedback = switch (direction) {
    SwipeDirection.like => HapticFeedback.mediumImpact(),
    SwipeDirection.pass => HapticFeedback.lightImpact(),
    SwipeDirection.superlike => HapticFeedback.successNotification(),
    null => HapticFeedback.warningNotification(),
  };
  // A nicety: a device without it is fine.
  feedback.ignore();
}

class SwipeDeck extends StatefulWidget {
  const SwipeDeck({
    super.key,
    required this.items,
    required this.blockedPerk,
    required this.onSwiped,
    required this.onBlocked,
    required this.onBurst,
    required this.onOpenProfile,
    required this.onShop,
    required this.onUndo,
    required this.canUndo,
    required this.superLikesLeft,
    required this.undosLeft,
  });

  // Remaining cards (pandas and ads), top first; not empty.
  final List<DeckItem> items;
  final Perk? Function(SwipeDirection direction) blockedPerk;
  final void Function(DeckItem item, SwipeDirection direction) onSwiped;
  final ValueChanged<Perk> onBlocked;
  // The parent plays the burst, so it outlives the deck.
  final ValueChanged<SwipeDirection> onBurst;
  final ValueChanged<Panda> onOpenProfile;
  final VoidCallback onShop;
  final VoidCallback onUndo;
  final bool canUndo;
  // Uses left today (null = unlimited), shown on the buttons.
  final int? superLikesLeft;
  final int? undosLeft;

  @override
  State<SwipeDeck> createState() => SwipeDeckState();
}

class SwipeDeckState extends State<SwipeDeck> {
  // One drag per card in the stack; a card that comes back later starts from zero.
  final _drags = <String, ValueNotifier<Offset>>{};
  final _cards = <String, GlobalKey<SwipeCardState>>{};

  // Swipes the top card, as after a choice made on the profile page.
  void swipe(SwipeDirection direction) =>
      _cards[widget.items.first.key]?.currentState?.swipe(direction);

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final top = widget.items.first;
    final isAd = top is AdItem;
    final subject = top is PandaItem ? top.panda.name : 'ad';
    // Top card plus 3 behind; the last is a hidden spare.
    final stack = widget.items.take(4).toList();
    bool gone(String key) => !stack.any((item) => item.key == key);
    _cards.removeWhere((key, _) => gone(key));
    _drags.removeWhere((key, _) => gone(key));
    ValueNotifier<Offset> dragOf(DeckItem item) =>
        _drags.putIfAbsent(item.key, () => ValueNotifier(Offset.zero));
    final lead = dragOf(top);
    final superLikes = widget.superLikesLeft;
    final undos = widget.undosLeft;

    return Column(
      spacing: context.ui(Spacing.s4),
      children: [
        // The cards keep their own drags.
        Expanded(
          child: NoTabSwipe(
            child: Padding(
              padding: const EdgeInsets.only(bottom: packPeek),
              child: Stack(
                fit: StackFit.expand,
                clipBehavior: Clip.none,
                // Bottom first, so the top card is drawn last.
                children: [
                  for (var i = stack.length - 1; i >= 0; i--)
                    SwipeCard(
                      key: _cards.putIfAbsent(stack[i].key, GlobalKey.new),
                      item: stack[i],
                      index: i,
                      drag: dragOf(stack[i]),
                      lead: lead,
                      // An ad costs nothing.
                      blockedPerk: stack[i] is AdItem
                          ? (_) => null
                          : widget.blockedPerk,
                      onSwiped: (direction) =>
                          widget.onSwiped(stack[i], direction),
                      onBlocked: (perk) {
                        _haptic(null);
                        widget.onBlocked(perk);
                      },
                      onCommit: (direction) {
                        if (stack[i] is AdItem) return;
                        _haptic(direction);
                        widget.onBurst(direction);
                      },
                      onOpenProfile: widget.onOpenProfile,
                      onShop: widget.onShop,
                    ),
                ],
              ),
            ),
          ),
        ),
        // The gaps close up where the buttons would not fit side by side.
        Center(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: [40.0, 56.0, 48.0, 56.0].fold(
                3 * context.ui(Spacing.s5),
                (sum, size) => sum + max(context.ui(size), minTouchTarget),
              ),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _RoundButton(
                  label:
                      'Undo last swipe${undos == null ? '' : ', $undos left today'}',
                  icon: MdiIcons.undoVariant,
                  size: 40,
                  iconSize: 20,
                  color: colors.muted,
                  count: undos,
                  onTap: widget.canUndo ? widget.onUndo : null,
                ),
                _RoundButton(
                  label: isAd ? 'Dismiss ad' : 'Pass on $subject',
                  icon: MdiIcons.close,
                  size: 56,
                  iconSize: 28,
                  color: colors.danger,
                  pull: (drag: lead, direction: SwipeDirection.pass),
                  onTap: () => swipe(SwipeDirection.pass),
                ),
                _RoundButton(
                  label: isAd
                      ? 'Dismiss ad'
                      : 'Super-like $subject${superLikes == null ? '' : ', $superLikes left today'}',
                  icon: MdiIcons.star,
                  size: 48,
                  iconSize: 24,
                  color: colors.accent,
                  count: superLikes,
                  pull: (drag: lead, direction: SwipeDirection.superlike),
                  onTap: () => swipe(SwipeDirection.superlike),
                ),
                _RoundButton(
                  label: isAd ? 'Open ad' : 'Like $subject',
                  icon: MdiIcons.heart,
                  size: 56,
                  iconSize: 28,
                  color: colors.onPrimary,
                  filled: true,
                  pull: (drag: lead, direction: SwipeDirection.like),
                  onTap: () => swipe(SwipeDirection.like),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

// Round action button: grows as the top card is dragged its way, bounces on tap.
class _RoundButton extends StatefulWidget {
  const _RoundButton({
    required this.label,
    required this.icon,
    required this.size,
    required this.iconSize,
    required this.color,
    required this.onTap,
    this.filled = false,
    this.count,
    this.pull,
  });

  final String label;
  final IconData icon;
  final double size;
  final double iconSize;
  final Color color;
  // Null disables it.
  final VoidCallback? onTap;
  final bool filled;
  final int? count;
  final ({ValueNotifier<Offset> drag, SwipeDirection direction})? pull;

  @override
  State<_RoundButton> createState() => _RoundButtonState();
}

class _RoundButtonState extends State<_RoundButton>
    with SingleTickerProviderStateMixin {
  late final _press = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 80),
  );

  @override
  void dispose() {
    _press.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final side = max(context.ui(widget.size), minTouchTarget);
    final reduced = reduceMotion(context);
    final pull = widget.pull;
    final span = swipeSpan(context);
    final count = widget.count;
    final button = Opacity(
      opacity: widget.onTap == null ? 0.4 : 1,
      child: Pressable(
        label: widget.label,
        onTap: widget.onTap,
        borderRadius: BorderRadius.circular(Radii.pill),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            Container(
              width: side,
              height: side,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: widget.filled ? colors.primary : colors.card,
                border: widget.filled
                    ? null
                    : Border.all(color: widget.color, width: 2),
              ),
              child: Icon(
                widget.icon,
                size: context.ui(widget.iconSize),
                color: widget.color,
              ),
            ),
            if (count != null)
              Positioned(
                top: -4,
                right: -4,
                child: Container(
                  constraints: const BoxConstraints(minWidth: 18),
                  padding: const EdgeInsets.symmetric(horizontal: 4),
                  decoration: BoxDecoration(
                    color: colors.ink,
                    borderRadius: BorderRadius.circular(Radii.pill),
                  ),
                  child: Text(
                    '$count',
                    textAlign: TextAlign.center,
                    style: context.metrics.meta.copyWith(color: colors.card),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
    if (reduced) return button;
    return Listener(
      onPointerDown: (_) {
        if (widget.onTap != null) _press.forward();
      },
      onPointerUp: (_) => _press.reverse(),
      onPointerCancel: (_) => _press.reverse(),
      child: AnimatedBuilder(
        animation: Listenable.merge([_press, ?pull?.drag]),
        child: button,
        builder: (context, child) => Transform.scale(
          scale:
              (1 +
                  0.15 *
                      (pull == null
                          ? 0
                          : swipeProgress(
                              pull.direction,
                              pull.drag.value,
                              span,
                            ))) *
              (1 - 0.15 * _press.value),
          child: child,
        ),
      ),
    );
  }
}
